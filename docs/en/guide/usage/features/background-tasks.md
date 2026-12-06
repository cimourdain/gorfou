# Background Tasks

**Settings → Background Tasks** shows the work the application does in the background, and lets you
start it, schedule it and see how it went. Tasks run **one at a time**: a task you start while another
runs waits its turn, in the order you asked.

The application ships a **Sync** task (see [Sync](./sync.md)) and two **placeholder** tasks, a quick one (about two seconds) and a long one (about
ten seconds, in five steps), to show how the page works. The placeholders do nothing useful.

![The Background Tasks page: the two tasks, and the Queued tab showing the running task with its current step](../../images/background-tasks-queued.png)

## The three tabs

Each tab shows how many entries it holds.

- **Queued**: the running task, with the step it is on, updated as it goes, then the tasks waiting
  behind it, in order.
- **Planned**: every schedule, across the tasks, each naming its task and when it runs next.

  ![The Planned tab: a task repeating every 2 hours and one planned once](../../images/background-tasks-planned.png)

- **History**: every past run, newest first, with its task, when it ran, whether it succeeded or
  failed (and why) and the steps it reported.

  ![The History tab: the retention setting, the purge button and two past runs, one failed](../../images/background-tasks-history.png)

The history is kept for **5 days** by default; change it from 1 to 365 days and **Save**. Older runs are
removed when the application starts and every hour, and **Purge now** removes them all at once.

## A task's own page

Click a task's name to open its page, with three tabs:

![A task's own page: its description and the Run now button](../../images/background-tasks-task.png)

- **Task definition**: its description and **Run now**, which starts it, or queues it behind the one
  running.
- **Plannification**: its schedules. **Add a schedule** takes **once** at a date and time, or
  **repeatedly** every N minutes, hours, days or weeks; each schedule can be edited or removed. A task
  with no schedule runs only when you ask.
- **History**: this task's runs only.

A schedule missed while the application was closed runs **once** the next time it starts. A one-time
schedule is removed after it ran. Schedules and history survive a restart, and are encrypted when you
set a [password](./general.md).

Moving the data folder waits for the running task to finish before restarting.
