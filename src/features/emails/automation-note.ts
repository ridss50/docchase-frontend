/**
 * The backend cannot tell the frontend whether its scheduler runs (contract §14), and on the current
 * deployment it does not, so automatic sending is never presented as certain.
 */
export const AUTOMATION_NOTE = 'Automatic reminders are sent only when scheduling is set up on the DocChase server. Manual reminders always work.';
