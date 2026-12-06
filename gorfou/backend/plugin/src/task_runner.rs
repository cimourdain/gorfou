//! The background task runner: it runs the application's tasks (see [`crate::tasks`]) **one at a
//! time**, in the order they were requested, starts the ones whose schedule is due, keeps the
//! history of the runs for a number of days and tells the window of every change.
//!
//! A [`Schedule`] is a [`Frequency`]: once at a date, or repeating every N minutes, hours, days or
//! weeks (a task without schedule is manual only). A schedule missed while the application was
//! closed runs once at the next start. Schedules are a collection (`task-schedules`) and the
//! history an item (`task-history`) of the template's `AppStorage`, so they are encrypted with a
//! password and survive a restart; the runner loads them once the data is unlocked.
//!
//! Exports [`Core`], [`Snapshot`], [`Schedule`], [`Frequency`], [`Run`], [`RunStatus`], [`TaskInfo`],
//! [`TaskRunner`], [`start`] and the constants of the retention.

use std::collections::VecDeque;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::app_storage::AppStorage;
use crate::tasks::BackgroundTask;

/// The collection of the schedules.
const SCHEDULES: &str = "task-schedules";
/// The item of the history and its retention.
const HISTORY: &str = "task-history";
/// The default number of days a run is kept.
pub const DEFAULT_RETENTION_DAYS: u32 = 5;
/// The bounds of the retention, in days.
pub const RETENTION_DAYS: std::ops::RangeInclusive<u32> = 1..=365;
/// The name of the event the window listens to.
pub const EVENT: &str = "template-tasks-changed";

/// The current time in milliseconds since the Unix epoch.
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

/// The state of a run.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RunStatus {
    /// Waiting for the running task to finish.
    Queued,
    /// Running now.
    Running,
    /// Finished without error.
    Succeeded,
    /// Finished with an error, or panicked.
    Failed,
}

/// One run of a task.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Run {
    /// Its identifier.
    pub id: String,
    /// The key of its task.
    pub task: String,
    /// When it was requested, in milliseconds since the Unix epoch.
    pub requested: i64,
    /// When it started.
    pub started: Option<i64>,
    /// When it finished.
    pub finished: Option<i64>,
    /// Where it is.
    pub status: RunStatus,
    /// The steps the task reported, in order.
    pub steps: Vec<String>,
    /// Why it failed.
    pub error: Option<String>,
    /// What asked for it: "manual" or "schedule".
    pub trigger: String,
}

/// How often a schedule runs its task.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Frequency {
    /// Once, at a date (milliseconds since the Unix epoch).
    Once {
        /// When.
        at: i64,
    },
    /// Again and again, every `every` minutes, hours, days or weeks.
    Every {
        /// How many units.
        every: u32,
        /// The unit: "minutes", "hours", "days" or "weeks".
        unit: Unit,
    },
}

/// The unit of a repeating schedule.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Unit {
    /// Minutes.
    Minutes,
    /// Hours.
    Hours,
    /// Days.
    Days,
    /// Weeks.
    Weeks,
}

impl Frequency {
    /// The length of a repeating schedule's interval, in milliseconds; `None` for a one-time one.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::task_runner::{Frequency, Unit};
    /// assert_eq!(Frequency::Every { every: 2, unit: Unit::Hours }.interval(), Some(7_200_000));
    /// assert_eq!(Frequency::Once { at: 5 }.interval(), None);
    /// ```
    pub fn interval(&self) -> Option<i64> {
        match self {
            Self::Once { .. } => None,
            Self::Every { every, unit } => {
                let minute = 60_000_i64;
                let size = match unit {
                    Unit::Minutes => minute,
                    Unit::Hours => minute * 60,
                    Unit::Days => minute * 60 * 24,
                    Unit::Weeks => minute * 60 * 24 * 7,
                };
                Some(size.saturating_mul(i64::from(*every)))
            }
        }
    }
}

/// A task's schedule.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Schedule {
    /// Its stable identifier.
    pub id: String,
    /// The key of the task it runs.
    pub task: String,
    /// How often.
    pub frequency: Frequency,
    /// When it runs next, in milliseconds since the Unix epoch.
    pub next_run: i64,
    /// When it was last changed (what a later merge compares).
    #[serde(default)]
    pub modified: i64,
}

/// A task, as the window lists it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct TaskInfo {
    /// Its key.
    pub key: String,
    /// Its name.
    pub label: String,
    /// Its description.
    pub description: String,
}

/// Everything the window shows about the tasks.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    /// The registered tasks.
    pub tasks: Vec<TaskInfo>,
    /// The run in progress.
    pub running: Option<Run>,
    /// The runs waiting, in order.
    pub queued: Vec<Run>,
    /// The past runs, newest first.
    pub history: Vec<Run>,
    /// Every saved schedule.
    pub schedules: Vec<Schedule>,
    /// How many days a run is kept.
    pub retention_days: u32,
    /// The saved data could not be read yet (it is locked).
    pub locked: bool,
}

/// What the runner changes.
struct State {
    running: Option<Run>,
    queue: VecDeque<Run>,
    history: Vec<Run>,
    schedules: Vec<Schedule>,
    retention_days: u32,
    loaded: bool,
}

/// The persisted shape of the history item.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedHistory {
    retention_days: u32,
    runs: Vec<Run>,
}

/// The runner, shared between the commands, the worker and the scheduler.
pub struct Core {
    tasks: &'static [BackgroundTask],
    storage: AppStorage,
    emit: Box<dyn Fn(&Snapshot) + Send + Sync>,
    state: Mutex<State>,
    working: AtomicBool,
    idle: Condvar,
    counter: AtomicU64,
}

/// The runner in the application's state, which the commands read.
pub struct TaskRunner(pub Arc<Core>);

impl Core {
    /// Creates a runner over the application's tasks.
    ///
    /// # Arguments
    ///
    /// * `tasks` - the tasks the application declares.
    /// * `storage` - where the schedules and the history are saved.
    /// * `emit` - called with the new snapshot after every change.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// use tauri_plugin_template::task_runner::Core;
    /// let dir = std::env::temp_dir().join("gorfou-doc-core");
    /// let core = Core::new(&[], AppStorage::new(dir), Box::new(|_| {}));
    /// assert!(core.snapshot().tasks.is_empty());
    /// ```
    pub fn new(
        tasks: &'static [BackgroundTask],
        storage: AppStorage,
        emit: Box<dyn Fn(&Snapshot) + Send + Sync>,
    ) -> Arc<Self> {
        Arc::new(Self {
            tasks,
            storage,
            emit,
            state: Mutex::new(State {
                running: None,
                queue: VecDeque::new(),
                history: Vec::new(),
                schedules: Vec::new(),
                retention_days: DEFAULT_RETENTION_DAYS,
                loaded: false,
            }),
            working: AtomicBool::new(false),
            idle: Condvar::new(),
            counter: AtomicU64::new(0),
        })
    }

    /// Locks the state, surviving a panic of another thread.
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Loads the saved schedules and history once, when the data can be read (not while it is
    /// locked by a password). Returns whether they are loaded.
    pub fn ensure_loaded(&self) -> bool {
        let mut state = self.lock();
        if state.loaded {
            return true;
        }
        let history = match self.storage.load(HISTORY) {
            Ok(value) => value,
            Err(e) => {
                log::debug!("The task history can't be read yet: {e}");
                return false;
            }
        };
        let schedules = match self.storage.collection(SCHEDULES) {
            Ok(collection) => collection,
            Err(e) => {
                log::debug!("The task schedules can't be read yet: {e}");
                return false;
            }
        };
        if let Some(saved) = history.and_then(|v| serde_json::from_value::<SavedHistory>(v).ok()) {
            state.retention_days = saved
                .retention_days
                .clamp(*RETENTION_DAYS.start(), *RETENTION_DAYS.end());
            state.history = saved.runs;
        }
        state.schedules = schedules
            .items
            .into_iter()
            .filter_map(|item| {
                let mut schedule: Schedule = serde_json::from_value(item.data).ok()?;
                schedule.id = item.id;
                schedule.modified = item.modified;
                Some(schedule)
            })
            .filter(|s| self.tasks.iter().any(|t| t.key == s.task))
            .collect();
        state.loaded = true;
        log::info!(
            "Loaded {} schedule(s) and {} past run(s)",
            state.schedules.len(),
            state.history.len()
        );
        true
    }

    /// Builds the snapshot of a locked state.
    fn snapshot_of(&self, state: &State) -> Snapshot {
        let mut history = state.history.clone();
        history.sort_by_key(|r| std::cmp::Reverse(r.finished.unwrap_or(r.requested)));
        Snapshot {
            tasks: self
                .tasks
                .iter()
                .map(|t| TaskInfo {
                    key: t.key.to_string(),
                    label: t.label.to_string(),
                    description: t.description.to_string(),
                })
                .collect(),
            running: state.running.clone(),
            queued: state.queue.iter().cloned().collect(),
            history,
            schedules: state.schedules.clone(),
            retention_days: state.retention_days,
            locked: !state.loaded,
        }
    }

    /// Everything the window shows.
    pub fn snapshot(&self) -> Snapshot {
        self.snapshot_of(&self.lock())
    }

    /// Tells the window the state changed.
    fn notify(&self) {
        (self.emit)(&self.snapshot());
    }

    /// Saves the history item (the runs and the retention).
    fn save_history(&self, state: &State) {
        let saved = SavedHistory {
            retention_days: state.retention_days,
            runs: state.history.clone(),
        };
        let result = serde_json::to_value(&saved)
            .map_err(|e| e.to_string())
            .and_then(|v| self.storage.save(HISTORY, &v).map_err(|e| e.to_string()));
        if let Err(e) = result {
            log::error!("The task history could not be saved: {e}");
        }
    }

    /// Requests a run of a task: it starts at once when none is running, else it waits in the queue.
    ///
    /// # Errors
    ///
    /// A message when the task is unknown or the saved data is still locked.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// use tauri_plugin_template::task_runner::Core;
    /// let dir = std::env::temp_dir().join("gorfou-doc-request-run");
    /// let core = Core::new(&[], AppStorage::new(dir), Box::new(|_| {}));
    /// assert!(core.request_run("nope", "manual").is_err());
    /// ```
    pub fn request_run(self: &Arc<Self>, task: &str, trigger: &str) -> Result<(), String> {
        if !self.tasks.iter().any(|t| t.key == task) {
            return Err(format!("unknown task \"{task}\""));
        }
        if !self.ensure_loaded() {
            return Err("the data is locked: enter the password".to_string());
        }
        log::info!("A run of the task {task} was requested ({trigger})");
        let run = Run {
            id: format!(
                "run-{}-{}",
                now_millis(),
                self.counter.fetch_add(1, Ordering::Relaxed)
            ),
            task: task.to_string(),
            requested: now_millis(),
            started: None,
            finished: None,
            status: RunStatus::Queued,
            steps: Vec::new(),
            error: None,
            trigger: trigger.to_string(),
        };
        self.lock().queue.push_back(run);
        self.notify();
        self.pump();
        Ok(())
    }

    /// Starts the worker thread when none is running.
    fn pump(self: &Arc<Self>) {
        if self.working.swap(true, Ordering::SeqCst) {
            return;
        }
        let core = Arc::clone(self);
        std::thread::spawn(move || core.work());
    }

    /// Runs the queue, one run at a time, until it is empty.
    fn work(self: Arc<Self>) {
        loop {
            let run = {
                let mut state = self.lock();
                match state.queue.pop_front() {
                    Some(mut run) => {
                        run.status = RunStatus::Running;
                        run.started = Some(now_millis());
                        state.running = Some(run.clone());
                        run
                    }
                    None => {
                        // Under the lock, so that a request can't slip in between.
                        self.working.store(false, Ordering::SeqCst);
                        self.idle.notify_all();
                        return;
                    }
                }
            };
            self.notify();
            let outcome = match self.tasks.iter().find(|t| t.key == run.task) {
                Some(task) => {
                    let core = Arc::clone(&self);
                    let report = move |step: &str| core.report(step);
                    catch_unwind(AssertUnwindSafe(|| (task.run)(&report)))
                        .unwrap_or_else(|_| Err("the task stopped unexpectedly".to_string()))
                }
                None => Err("the task is no longer declared".to_string()),
            };
            let mut state = self.lock();
            if let Some(mut finished) = state.running.take() {
                finished.finished = Some(now_millis());
                match outcome {
                    Ok(()) => finished.status = RunStatus::Succeeded,
                    Err(reason) => {
                        log::warn!("The task {} failed: {reason}", finished.task);
                        finished.status = RunStatus::Failed;
                        finished.error = Some(reason);
                    }
                }
                log::info!("The task {} finished: {:?}", finished.task, finished.status);
                state.history.push(finished);
                self.purge_locked(&mut state, now_millis());
                self.save_history(&state);
            }
            drop(state);
            self.notify();
        }
    }

    /// Records a step of the running task and tells the window.
    fn report(&self, step: &str) {
        log::debug!("A task reported a step");
        if let Some(run) = self.lock().running.as_mut() {
            run.steps.push(step.to_string());
        }
        self.notify();
    }

    /// Removes the runs older than the retention from a locked state.
    fn purge_locked(&self, state: &mut State, now: i64) {
        let limit = now - i64::from(state.retention_days) * 86_400_000;
        state
            .history
            .retain(|r| r.finished.unwrap_or(r.requested) >= limit);
    }

    /// Removes the runs older than the retention, saves and tells the window.
    ///
    /// # Returns
    ///
    /// How many runs were removed.
    pub fn purge(&self, now: i64) -> usize {
        let mut state = self.lock();
        if !state.loaded {
            return 0;
        }
        let before = state.history.len();
        self.purge_locked(&mut state, now);
        let removed = before - state.history.len();
        if removed > 0 {
            log::info!("Purged {removed} past run(s)");
            self.save_history(&state);
            drop(state);
            self.notify();
        }
        removed
    }

    /// Sets how many days a run is kept (1 to 365), purges and saves.
    ///
    /// # Errors
    ///
    /// A message when the number is out of range or the data is locked.
    pub fn set_retention(&self, days: u32) -> Result<(), String> {
        if !RETENTION_DAYS.contains(&days) {
            return Err(format!(
                "the history is kept for {} to {} days",
                RETENTION_DAYS.start(),
                RETENTION_DAYS.end()
            ));
        }
        if !self.ensure_loaded() {
            return Err("the data is locked: enter the password".to_string());
        }
        let mut state = self.lock();
        state.retention_days = days;
        self.purge_locked(&mut state, now_millis());
        self.save_history(&state);
        drop(state);
        self.notify();
        Ok(())
    }

    /// Removes every past run now ("Purge now" empties what the retention would keep too).
    ///
    /// # Errors
    ///
    /// A message when the data is locked.
    pub fn purge_all(&self) -> Result<(), String> {
        if !self.ensure_loaded() {
            return Err("the data is locked: enter the password".to_string());
        }
        let mut state = self.lock();
        state.history.clear();
        self.save_history(&state);
        drop(state);
        self.notify();
        Ok(())
    }

    /// Adds a schedule (without id) or replaces one (with its id).
    ///
    /// # Errors
    ///
    /// A message when the task is unknown, the frequency invalid or the data locked.
    pub fn put_schedule(
        &self,
        id: Option<String>,
        task: &str,
        frequency: Frequency,
        now: i64,
    ) -> Result<(), String> {
        if !self.tasks.iter().any(|t| t.key == task) {
            return Err(format!("unknown task \"{task}\""));
        }
        let next_run = match frequency {
            Frequency::Once { at } => at,
            Frequency::Every { every, .. } => {
                if every == 0 {
                    return Err("repeat every 1 or more".to_string());
                }
                now + frequency.interval().unwrap_or(0)
            }
        };
        if !self.ensure_loaded() {
            return Err("the data is locked: enter the password".to_string());
        }
        let id = id.unwrap_or_else(|| {
            format!(
                "schedule-{}-{}",
                now,
                self.counter.fetch_add(1, Ordering::Relaxed)
            )
        });
        let schedule = Schedule {
            id: id.clone(),
            task: task.to_string(),
            frequency,
            next_run,
            modified: now,
        };
        self.save_schedule(&schedule)?;
        let mut state = self.lock();
        match state.schedules.iter_mut().find(|s| s.id == id) {
            Some(existing) => *existing = schedule,
            None => state.schedules.push(schedule),
        }
        drop(state);
        self.notify();
        Ok(())
    }

    /// Saves a schedule in its collection.
    fn save_schedule(&self, schedule: &Schedule) -> Result<(), String> {
        let data = serde_json::to_value(schedule).map_err(|e| e.to_string())?;
        self.storage
            .put(SCHEDULES, &schedule.id, data)
            .map_err(|e| e.to_string())
    }

    /// Removes a schedule; its deletion is recorded.
    ///
    /// # Errors
    ///
    /// A message when the data is locked or can't be written.
    pub fn remove_schedule(&self, id: &str) -> Result<(), String> {
        if !self.ensure_loaded() {
            return Err("the data is locked: enter the password".to_string());
        }
        self.storage
            .remove(SCHEDULES, id)
            .map_err(|e| e.to_string())?;
        self.lock().schedules.retain(|s| s.id != id);
        self.notify();
        Ok(())
    }

    /// Starts the runs whose schedule is due at `now`, and moves each schedule on: a repeating one
    /// to its next date after `now` (a missed one runs once), a one-time one is removed. Also
    /// purges the history.
    pub fn tick(self: &Arc<Self>, now: i64) {
        if !self.ensure_loaded() {
            return;
        }
        let due: Vec<Schedule> = self
            .lock()
            .schedules
            .iter()
            .filter(|s| s.next_run <= now)
            .cloned()
            .collect();
        for schedule in due {
            if self.request_run(&schedule.task, "schedule").is_err() {
                continue;
            }
            match schedule.frequency.interval() {
                Some(interval) if interval > 0 => {
                    let mut next = schedule.next_run;
                    while next <= now {
                        next += interval;
                    }
                    let moved = Schedule {
                        next_run: next,
                        modified: now,
                        ..schedule.clone()
                    };
                    if self.save_schedule(&moved).is_ok() {
                        if let Some(s) = self.lock().schedules.iter_mut().find(|s| s.id == moved.id)
                        {
                            *s = moved;
                        }
                    }
                }
                _ => {
                    let _ = self.remove_schedule(&schedule.id);
                }
            }
        }
        self.purge(now);
    }

    /// Waits until no run is active nor queued, up to a time.
    ///
    /// # Returns
    ///
    /// Whether the runner is idle.
    pub fn wait_idle(&self, timeout: Duration) -> bool {
        let state = self.lock();
        let busy = |s: &mut State| {
            s.running.is_some() || !s.queue.is_empty() || self.working.load(Ordering::SeqCst)
        };
        let (mut state, _) = self
            .idle
            .wait_timeout_while(state, timeout, busy)
            .unwrap_or_else(|e| e.into_inner());
        !busy(&mut state)
    }
}

/// Creates the runner of an application, manages it in the application's state (as a
/// [`TaskRunner`]) and starts its scheduler. The window hears of every change through the
/// [`EVENT`] event.
///
/// # Arguments
///
/// * `app` - the application's handle.
/// * `tasks` - the tasks the application declares.
/// * `storage` - where the schedules and the history are saved.
///
/// # Examples
///
/// ```text
/// task_runner::start(app.handle(), tasks::TASKS, storage.clone());
/// ```
pub fn start<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    tasks: &'static [BackgroundTask],
    storage: AppStorage,
) {
    use tauri::{Emitter, Manager};
    let handle = app.clone();
    let core = Core::new(
        tasks,
        storage,
        Box::new(move |snapshot| {
            if let Err(e) = handle.emit(EVENT, snapshot) {
                log::warn!("The tasks event could not be sent: {e}");
            }
        }),
    );
    app.manage(TaskRunner(Arc::clone(&core)));
    start_scheduler(core);
}

/// Starts the scheduler: a thread that checks the schedules every 30 seconds, starting a missed
/// one at the first check, and purges the history (at start and then hourly).
///
/// # Arguments
///
/// * `core` - the runner.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::app_storage::AppStorage;
/// use tauri_plugin_template::task_runner::{start_scheduler, Core};
/// let dir = std::env::temp_dir().join("gorfou-doc-scheduler");
/// start_scheduler(Core::new(&[], AppStorage::new(dir), Box::new(|_| {})));
/// ```
pub fn start_scheduler(core: Arc<Core>) {
    std::thread::spawn(move || loop {
        core.tick(now_millis());
        std::thread::sleep(Duration::from_secs(30));
    });
}

#[cfg(test)]
mod tests {
    //! Tests of the runner: one at a time, in order, schedules, history and persistence.

    use super::*;
    use std::sync::atomic::AtomicUsize;

    static ACTIVE: AtomicUsize = AtomicUsize::new(0);
    static OVERLAP: AtomicBool = AtomicBool::new(false);

    fn slow(report: &crate::tasks::Report) -> Result<(), String> {
        if ACTIVE.fetch_add(1, Ordering::SeqCst) > 0 {
            OVERLAP.store(true, Ordering::SeqCst);
        }
        report("Step 1 of 2…");
        std::thread::sleep(Duration::from_millis(40));
        report("Step 2 of 2…");
        ACTIVE.fetch_sub(1, Ordering::SeqCst);
        Ok(())
    }
    fn failing(_: &crate::tasks::Report) -> Result<(), String> {
        Err("it broke".to_string())
    }
    fn panicking(_: &crate::tasks::Report) -> Result<(), String> {
        panic!("boom")
    }

    static TASKS: [BackgroundTask; 3] = [
        BackgroundTask {
            key: "slow",
            label: "Slow",
            description: "d",
            run: slow,
        },
        BackgroundTask {
            key: "failing",
            label: "Failing",
            description: "d",
            run: failing,
        },
        BackgroundTask {
            key: "panicking",
            label: "Panicking",
            description: "d",
            run: panicking,
        },
    ];

    fn core(name: &str) -> (Arc<Core>, std::path::PathBuf, Arc<Mutex<usize>>) {
        let dir = std::env::temp_dir().join(format!("gorfou-runner-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let events = Arc::new(Mutex::new(0));
        let seen = Arc::clone(&events);
        let core = Core::new(
            &TASKS,
            AppStorage::new(dir.clone()),
            Box::new(move |_| *seen.lock().unwrap() += 1),
        );
        (core, dir, events)
    }

    #[test]
    fn runs_one_at_a_time_in_request_order_and_keeps_the_history() {
        let (core, dir, events) = core("order");
        core.request_run("slow", "manual").unwrap();
        core.request_run("failing", "manual").unwrap();
        core.request_run("slow", "manual").unwrap();
        assert!(!core.snapshot().queued.is_empty() || core.snapshot().running.is_some());
        assert!(core.wait_idle(Duration::from_secs(5)));
        assert!(!OVERLAP.load(Ordering::SeqCst), "two tasks ran at once");
        let mut runs = core.snapshot().history;
        // Runs are numbered in request order; they started in that order.
        runs.sort_by_key(|r| r.id.rsplit('-').next().and_then(|n| n.parse::<u64>().ok()));
        let order: Vec<&str> = runs.iter().map(|r| r.task.as_str()).collect();
        assert_eq!(order, ["slow", "failing", "slow"]);
        let snapshot = core.snapshot();
        assert_eq!(snapshot.history.len(), 3);
        let failed = snapshot
            .history
            .iter()
            .find(|r| r.task == "failing")
            .unwrap();
        assert_eq!(
            (failed.status, failed.error.as_deref()),
            (RunStatus::Failed, Some("it broke"))
        );
        let done = snapshot.history.iter().find(|r| r.task == "slow").unwrap();
        assert_eq!(done.steps, vec!["Step 1 of 2…", "Step 2 of 2…"]);
        assert!(
            *events.lock().unwrap() >= 6,
            "the window is told of every change"
        );
        // The history survives a restart.
        let again = Core::new(&TASKS, AppStorage::new(dir.clone()), Box::new(|_| {}));
        again.ensure_loaded();
        assert_eq!(again.snapshot().history.len(), 3);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_panicking_task_fails_without_stopping_the_runner() {
        let (core, dir, _) = core("panic");
        core.request_run("panicking", "manual").unwrap();
        assert!(core.wait_idle(Duration::from_secs(5)));
        let run = &core.snapshot().history[0];
        assert_eq!(run.status, RunStatus::Failed);
        assert!(core.request_run("nope", "manual").is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn schedules_run_when_due_once_or_repeating_and_survive_a_restart() {
        let (core, dir, _) = core("schedule");
        let every = Frequency::Every {
            every: 1,
            unit: Unit::Minutes,
        };
        core.put_schedule(Some("repeat".into()), "failing", every, 1_000)
            .unwrap();
        core.put_schedule(
            Some("once".into()),
            "panicking",
            Frequency::Once { at: 5_000 },
            1_000,
        )
        .unwrap();
        assert!(core.put_schedule(None, "nope", every, 0).is_err());
        assert!(core
            .put_schedule(
                None,
                "slow",
                Frequency::Every {
                    every: 0,
                    unit: Unit::Days
                },
                0
            )
            .is_err());
        let again = Core::new(&TASKS, AppStorage::new(dir.clone()), Box::new(|_| {}));
        again.ensure_loaded();
        assert_eq!(again.snapshot().schedules.len(), 2);
        // Missed for a long time: each runs once, the one-time one is removed, the repeating one moves on.
        core.tick(10_000_000);
        assert!(core.wait_idle(Duration::from_secs(5)));
        let snapshot = core.snapshot();
        assert_eq!(snapshot.history.len(), 2);
        assert!(snapshot.history.iter().all(|r| r.trigger == "schedule"));
        assert_eq!(snapshot.schedules.len(), 1);
        assert!(snapshot.schedules[0].next_run > 10_000_000);
        core.remove_schedule("repeat").unwrap();
        assert!(core.snapshot().schedules.is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_history_is_purged_after_the_retention_and_the_retention_is_bounded() {
        let (core, dir, _) = core("purge");
        core.request_run("failing", "manual").unwrap();
        assert!(core.wait_idle(Duration::from_secs(5)));
        assert_eq!(core.purge(now_millis()), 0);
        assert_eq!(
            core.purge(now_millis() + 6 * 86_400_000),
            1,
            "older than the default 5 days"
        );
        assert!(core.set_retention(0).is_err() && core.set_retention(366).is_err());
        core.set_retention(30).unwrap();
        assert_eq!(core.snapshot().retention_days, 30);
        core.request_run("failing", "manual").unwrap();
        assert!(core.wait_idle(Duration::from_secs(5)));
        core.purge_all().unwrap();
        assert!(core.snapshot().history.is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn nothing_runs_while_the_data_is_locked() {
        let (_, dir, _) = core("locked");
        std::fs::create_dir_all(&dir).unwrap();
        let security = Arc::new(crate::security::Security::with_cost(
            &dir,
            crate::security::Cost {
                memory: 8,
                iterations: 1,
                parallelism: 1,
            },
        ));
        security.enable("a long password").unwrap();
        let storage = AppStorage::with_security(dir.clone(), Arc::clone(&security));
        storage
            .save(
                HISTORY,
                &serde_json::json!({"retentionDays": 5, "runs": []}),
            )
            .unwrap();
        let locked_security = Arc::new(crate::security::Security::new(&dir));
        let locked = Core::new(
            &TASKS,
            AppStorage::with_security(dir.clone(), locked_security.clone()),
            Box::new(|_| {}),
        );
        assert!(locked.request_run("failing", "manual").is_err());
        assert!(locked.snapshot().locked);
        locked_security.unlock("a long password").unwrap();
        assert!(locked.request_run("failing", "manual").is_ok());
        assert!(locked.wait_idle(Duration::from_secs(5)));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
