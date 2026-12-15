# Changelog

## [1.0.0](https://github.com/Ansht23/flowdesk/releases/tag/v1.0.0) · 2026-12-15

### Deadline filters for open work

- Added overdue, due today, next seven days and undated filters for open tasks.
- Deadline filters combine with text search, priority and assignee selections. All dates includes completed tasks.
- Date tests cover year boundaries and completed tasks. Workspace tests cover invitations, access roles and revision conflicts.
- Added production build checks and PostgreSQL-backed tests on pushes to main, pull requests and Sundays.
