# Frontend email API

How the Next.js frontend works with DocChase email: history, delivery status, retries, resends, reminders, previews, preferences and reminder settings. Everything here is taken from the backend code as it is today. If something is not listed, it does not exist.

- Base URL: `${NEXT_PUBLIC_API_URL}`, for example `https://docchase-backend.onrender.com/api/v1`.
- All paths below are relative to `/api/v1`.

## Contents

1. [Feature status](#1-feature-status)
2. [Conventions: authentication, CSRF, errors, pagination](#2-conventions)
3. [Shared types](#3-shared-types)
4. [Email history and delivery status](#4-email-history-and-delivery-status)
5. [Retrying a failed email](#5-retrying-a-failed-email)
6. [Resending a document request link](#6-resending-a-document-request-link)
7. [Manual reminders and reminder history](#7-manual-reminders-and-reminder-history)
8. [Email templates and previews](#8-email-templates-and-previews)
9. [Automated reminder settings](#9-automated-reminder-settings)
10. [Notification preferences](#10-notification-preferences)
11. [Email-related notifications and analytics](#11-email-related-notifications-and-analytics)
12. [Retry vs resend vs reminder](#12-retry-vs-resend-vs-reminder)
13. [Endpoints that are not for the frontend](#13-endpoints-that-are-not-for-the-frontend)
14. [Missing features and workarounds](#14-missing-features-and-workarounds)

---

## 1. Feature status

| Feature | Status | Endpoint(s) |
|---|---|---|
| Email history | **Implemented** | `GET /email-logs` |
| Email delivery status | **Implemented** | `deliveryStatus` on each history item and as a filter. "Delivered", "bounced" and "complained" need Resend webhooks configured on the backend |
| Client-specific email history | **Implemented** | `GET /email-logs?clientId=…` |
| Request-specific email history | **Implemented** | `GET /email-logs?requestId=…` |
| Retrying failed emails | **Implemented** | `POST /email-logs/:id/retry` |
| Resending document requests | **Implemented** (per contact) | `POST /requests/:id/links/email` |
| Manual reminders | **Implemented** | `POST /reminders/:requestId/send` |
| Reminder history per request | **Implemented** | `GET /reminders/:requestId/history` |
| Email previews | **Implemented** for templates, with sample data | `POST /email-templates/:type/preview`. There is no preview of a specific email that was sent |
| Test email | **Implemented** (to the signed-in member only) | `POST /email-templates/:type/test` |
| Template customization | **Implemented** | `GET /email-templates`, `PUT` and `DELETE /email-templates/:type` |
| Automated reminder settings | **Implemented** (settings), **partial** (execution) | `GET` and `PUT /settings/reminder-rules`, `GET` and `PATCH /settings`, per-request pause and resume. Automatic sending only runs where a worker or the optional scheduler endpoint is set up |
| Notification preferences | **Partial** | `PATCH /users/me/preferences` mutes in-app notification types. The only email effect: muting `request_submitted` also stops the staff "client submitted" emails. There are no per-email-type preferences |
| Email analytics | **Partial** | No email analytics endpoint. Reminder metrics exist in reports (`GET /reports/metrics`, `GET /reports/reminder-effectiveness`). Counts by delivery status can be read from `meta.total` of filtered history queries |
| Suppression list (blocked addresses) | **Missing** (API) | Blocked addresses show as `deliveryStatus: "suppressed"`, `"bounced"` or `"complained"`, but there is no endpoint to list or unblock them |
| Single email detail | **Missing** | No `GET /email-logs/:id`. The list item already contains every field |
| Whether automation is running | **Missing** | No endpoint tells the frontend whether a worker or scheduler is set up |

---

## 2. Conventions

### Authentication

Staff endpoints use the HTTP-only session cookie `docchase_session`, which is set by `POST /auth/login`. Send every request with `credentials: 'include'`. Without a valid session the response is `401 UNAUTHENTICATED`. Members who belong to no active organization get `403 NO_ORGANIZATION` on every endpoint in this document.

### CSRF and origin

- Every request except `GET`, `HEAD` and `OPTIONS` must send the header `X-CSRF-Token: <token>`. The token is the `csrfToken` field of `GET /auth/me`. A missing or wrong token gives `403 CSRF` ("Your session changed. Refresh the page and try again.").
- For changing requests, an `Origin` header that is not exactly the backend's `WEB_URL` is refused with `403 FORBIDDEN`.
- CORS allows only `Content-Type` and `X-CSRF-Token` as request headers, with credentials. `X-Request-Id` and `Content-Disposition` are exposed.
- Send JSON bodies with `Content-Type: application/json`. The existing `src/lib/api.ts` in the frontend already does all of this.

### Permissions

Endpoints check permissions, not role names. These are the default role permissions; an owner can change them under `PUT /settings/role-permissions/:role`, so read the current member's actual permissions from `GET /auth/me` → `permissions`.

| Permission | Owner | Admin | Accountant |
|---|:-:|:-:|:-:|
| `requests.manage` | ✓ | ✓ | ✓ |
| `reminders.manage` | ✓ | ✓ | ✓ |
| `automation.manage` | ✓ | ✓ | |
| `settings.manage` | ✓ | | |
| `reports.view` | ✓ | ✓ | |
| `clients.view_all` | ✓ | ✓ | |

**Client scope.** A member without `clients.view_all` (an accountant, by default) only sees records of clients assigned to them. For email history this means they only see emails linked to one of their clients. Emails with no client (team invitations, staff notifications, account emails) are hidden from them. Records outside the scope answer `404`, as if they did not exist.

### Error format

Every error has this shape, whatever the status:

```ts
interface ApiErrorBody {
  error: {
    code: string;                                   // machine-readable, e.g. "RETRY_TOO_SOON"
    message: string;                                // human-readable, safe to show
    details?: { path: string; message: string }[];  // field errors, mostly on 400
    requestId?: string;                             // also in the X-Request-Id header
  };
}
```

```json
{ "error": { "code": "BAD_REQUEST", "message": "Unknown value \"opened\"", "details": [{ "path": "deliveryStatus", "message": "Unknown value \"opened\"" }], "requestId": "5b0e6a1e-7d43-4c0c-9a51-2f4f3c1d8e21" } }
```

Common codes on every endpoint below:

| Status | Code | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Body or query failed validation |
| 400 | `HTTP_ERROR` | A path id is not a UUID ("Validation failed (uuid is expected)") |
| 401 | `UNAUTHENTICATED` | No valid session |
| 403 | `CSRF`, `FORBIDDEN`, `NO_ORGANIZATION` | CSRF token, origin, missing permission, no organization |
| 404 | `NOT_FOUND` | Missing, or belongs to another organization or client scope |
| 500 | `INTERNAL` | Unexpected; quote the `requestId` |

### Pagination, sorting and filtering

Paginated endpoints accept:

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `page` | integer ≥ 1 | `1` | |
| `pageSize` | integer 1–200 | `25` | |
| `search` | string ≤ 200 | none | Endpoint-specific, case-insensitive substring |
| `sort` | string | none | Must be one of the endpoint's sortable keys, otherwise `400 BAD_REQUEST` ("Cannot sort by …") |
| `order` | `asc` or `desc` | `asc` | Only used together with `sort`. Without `sort` the endpoint's default order applies |

Multi-value filters are comma-separated (`deliveryStatus=failed,bounced`). An unknown value gives `400`.

They answer:

```ts
interface PageMeta { page: number; pageSize: number; total: number; totalPages: number }
interface Page<T> { data: T[]; meta: PageMeta }
```

---

## 3. Shared types

These match `packages/types` and `packages/shared` in the backend. Copy the backend's versions of those files into the frontend's `packages/` to stay in sync; the frontend copies predate the email changes.

```ts
/** packages/shared/src/emails.ts */
export type EmailType =
  | 'account_verification' | 'welcome' | 'password_reset' | 'password_changed'
  | 'team_invitation' | 'invitation_accepted'
  | 'document_request' | 'upcoming_deadline' | 'overdue_reminder'
  | 'document_rejection' | 'resubmission_request' | 'submission_confirmation'
  | 'request_completion' | 'request_cancelled'
  | 'client_submission' | 'documents_received';

export const EMAIL_TYPES: Record<EmailType, string> = {
  account_verification: 'Account verification', welcome: 'Welcome', password_reset: 'Password reset', password_changed: 'Password changed',
  team_invitation: 'Team invitation', invitation_accepted: 'Invitation accepted', document_request: 'Document request',
  upcoming_deadline: 'Upcoming deadline', overdue_reminder: 'Overdue reminder', document_rejection: 'Document rejection',
  resubmission_request: 'Resubmission request', submission_confirmation: 'Submission confirmation', request_completion: 'Request completion',
  request_cancelled: 'Request cancelled', client_submission: 'New client submission (to staff)', documents_received: 'All documents received (to staff)',
};

/** Templates that need no {{upload_link}} (they inform only). */
export const LINKLESS_EMAIL_TYPES: EmailType[] = ['request_completion', 'request_cancelled'];

/** packages/types/src/index.ts */
export type EmailDeliveryStatus =
  | 'pending' | 'processing' | 'accepted' | 'delayed' | 'delivered'
  | 'failed' | 'bounced' | 'complained' | 'suppressed' | 'cancelled';

export interface EmailLog {
  id: string;
  type: string;                    // an EmailType; typed as string because older rows may carry other values
  toEmail: string;
  toName: string | null;
  subject: string;
  body: string;                    // plain-text body with every link replaced by "[secure link]"; "" if the email was never accepted
  status: 'sent' | 'failed';       // two-value summary: "sent" for accepted, delayed and delivered, otherwise "failed"
  deliveryStatus: EmailDeliveryStatus;
  provider: string | null;         // "resend", "mailpit", "mock", "disabled"
  attemptCount: number;
  lastAttemptAt: string | null;    // ISO 8601
  acceptedAt: string | null;       // the provider took the message
  deliveredAt: string | null;      // the receiving server accepted it (webhook)
  failedAt: string | null;
  error: string | null;            // safe, sanitized reason; never contains links or credentials
  clientName: string | null;
  requestId: string | null;
  requestTitle: string | null;
  createdAt: string;               // first attempt
  canRetry: boolean;               // true when POST /email-logs/:id/retry may be offered
}
```

### What each delivery status means

| `deliveryStatus` | Meaning | Final? | Suggested UI |
|---|---|---|---|
| `pending` | An attempt failed temporarily; it is retried automatically (up to 5 attempts) | No | "Retrying", show `error` |
| `processing` | Reserved; not currently written | — | Treat as pending |
| `accepted` | Resend (or Mailpit) accepted the message. **This is not delivery** | No | "Sent" |
| `delayed` | The receiving server delayed it, or bounced it temporarily | No | "Delayed" |
| `delivered` | The receiving server accepted it (from the `email.delivered` webhook) | Yes | "Delivered" |
| `failed` | Gave up: a permanent rejection, or 5 failed attempts | Yes | "Failed"; offer retry if `canRetry` |
| `bounced` | Permanent bounce. **The address is now blocked** | Yes | "Bounced: fix the email address" |
| `complained` | The recipient marked it as spam. **The address is now blocked** | Yes | "Marked as spam" |
| `suppressed` | Not sent because the address is blocked | Yes | "Blocked address" |
| `cancelled` | Not sent on purpose: delivery was disabled when it was due | Yes | "Not sent"; offer retry if `canRetry` |

A message can move forward along `accepted → delayed → delivered`. A complaint can come after `delivered`. A late or out-of-order webhook never moves the status back.

---

## 4. Email history and delivery status

### `GET /email-logs`

| | |
|---|---|
| Permissions | Any signed-in member of the organization. Results are limited by client scope (§2) |
| Headers | Session cookie. No CSRF token (GET) |
| Body | None |

**Query parameters** (all optional; they combine with AND):

| Parameter | Type | Behavior |
|---|---|---|
| `page`, `pageSize`, `order` | see §2 | |
| `sort` | `createdAt` \| `toEmail` \| `status` \| `deliveryStatus` | Default when omitted: newest first (`createdAt` descending) |
| `search` | string | Matches the recipient email **or** the subject (substring, case-insensitive). Recipient names are not searched |
| `status` | CSV of `sent`, `failed` | The two-value summary |
| `deliveryStatus` | CSV of the 10 statuses in §3 | For example `failed,bounced,complained,suppressed` for a "Problems" tab |
| `type` | string, at most 40 characters | Exact email type, such as `document_request`. Not validated: an unknown type returns an empty page |
| `clientId` | UUID | Client-specific history |
| `requestId` | UUID | Request-specific history |

**Response** `200 Page<EmailLog>`:

```json
{
  "data": [
    {
      "id": "0f3c9a52-4b7e-4f0e-9d39-6c1a2b7e8d10",
      "type": "document_request",
      "toEmail": "maya.chen@example.com",
      "toName": "Maya Chen",
      "subject": "Document Request – November 2026",
      "body": "Hello Maya Chen,\n\nRivera & Co Accounting has requested the following documents for November 2026:\n\n• Bank statements\n• Purchase invoices\n\nPlease upload your documents securely using the button below. No account or password is needed.\n\n[secure link]\n\nIf you have any questions, please contact your accounting firm.\n\nThank you,\nRivera & Co Accounting",
      "status": "sent",
      "deliveryStatus": "delivered",
      "provider": "resend",
      "attemptCount": 1,
      "lastAttemptAt": "2026-12-01T09:14:03.120Z",
      "acceptedAt": "2026-12-01T09:14:03.120Z",
      "deliveredAt": "2026-12-01T09:14:05.000Z",
      "failedAt": null,
      "error": null,
      "clientName": "Chen Design Studio",
      "requestId": "a7d2e1f4-3c5b-4a69-8e0d-1b2c3d4e5f60",
      "requestTitle": "November 2026 bookkeeping",
      "createdAt": "2026-12-01T09:14:03.120Z",
      "canRetry": false
    },
    {
      "id": "6e1d7b30-92aa-4c1e-b0d4-0a9f8e7d6c51",
      "type": "upcoming_deadline",
      "toEmail": "old-address@example.org",
      "toName": "Tom Okafor",
      "subject": "Pending documents for Q4 2026 VAT",
      "body": "Hi Tom Okafor, …",
      "status": "failed",
      "deliveryStatus": "bounced",
      "provider": "resend",
      "attemptCount": 1,
      "lastAttemptAt": "2026-12-02T08:00:12.400Z",
      "acceptedAt": "2026-12-02T08:00:12.400Z",
      "deliveredAt": null,
      "failedAt": "2026-12-02T08:00:15.000Z",
      "error": "Permanent: General: 550 5.1.1 user unknown",
      "clientName": "Okafor Logistics",
      "requestId": "c1b2a3d4-e5f6-4789-90ab-cdef01234567",
      "requestTitle": "Q4 2026 VAT",
      "createdAt": "2026-12-02T08:00:12.400Z",
      "canRetry": false
    }
  ],
  "meta": { "page": 1, "pageSize": 25, "total": 2, "totalPages": 1 }
}
```

**Errors:** the common ones (§2). `400 BAD_REQUEST` for an unknown `status` or `deliveryStatus` value, a `pageSize` over 200, an unknown `sort`, or a non-UUID `clientId` or `requestId`.

**Notes**

- There is **one history row per email message**. Automatic retries update the same row (`attemptCount`, `lastAttemptAt`, `error`). A staff retry or resend creates a **new** row.
- Rows appear after the first delivery attempt. An email waiting for its very first attempt has no row yet. With immediate delivery that window is only the duration of the API call that caused it.
- Emails that were dropped because there was nothing left to send (the request was completed or cancelled, the contact lost portal access, nothing is missing any more) are not recorded. Blocked addresses (`suppressed`) and disabled delivery (`cancelled`) are recorded.
- Account emails (verification, password reset and changed, welcome) belong to the person's account. Password emails have no organization and never appear in organization history.
- Polling: delivery events arrive by webhook seconds or minutes later. Refetch on focus, or every 30–60 seconds, while a row is `accepted`, `pending` or `delayed`.

---

## 5. Retrying a failed email

### `POST /email-logs/:id/retry`

Sends the same email again **as a new message**, to the same recipient, with content rebuilt from current data (for a document request: a fresh secure link and the current list of documents).

| | |
|---|---|
| Permissions | `requests.manage` **or** `automation.manage`, plus client scope |
| Headers | Session cookie and `X-CSRF-Token` |
| Path | `id`: the `EmailLog.id` (UUID) |
| Body | None |

**Eligibility.** Show the button when `canRetry` is `true`. The server checks again:

1. `deliveryStatus` is `failed` or `cancelled`
2. The email was a client request email, a team invitation or a staff email (account emails cannot be retried by staff)
3. Email delivery is not disabled
4. The address is not blocked
5. For request emails: the member can see the request, and it is still open (completion, cancellation and submission-confirmation emails are allowed for closed requests)
6. It was not retried in the last 5 minutes

**Response** `202`:

```ts
interface RetryResponse { queued: true }
```
```json
{ "queued": true }
```

`202` means the new message was created. With immediate delivery (the production setting) the first attempt has already happened when the response arrives. Refetch the history to see the new row and its status. Retrying never changes the original row.

**Errors**

| Status | Code | Message (example) |
|---|---|---|
| 404 | `NOT_FOUND` | "Email not found": another organization, or outside the member's client scope |
| 409 | `NOT_RETRYABLE` | "Only failed emails can be sent again", "This address cannot receive email from DocChase any more", or "This email cannot be sent again from here" |
| 409 | `SUPPRESSED` | "This address bounced or reported an earlier email as spam, so it is not emailed any more" |
| 409 | `REQUEST_CLOSED` | "This request is completed, so the email is no longer needed" |
| 429 | `RETRY_TOO_SOON` | "This email was sent again less than five minutes ago" |
| 503 | `MAIL_DISABLED` | "Email delivery is turned off" |
| 403 | `FORBIDDEN` | Missing permission |

---

## 6. Resending a document request link

### `POST /requests/:id/links/email`

Emails a **new secure portal link** to one contact of an open request. The message type is `document_request`, so it contains the request's full checklist and the due date. Existing links keep working.

| | |
|---|---|
| Permissions | `requests.manage`, plus client scope |
| Headers | Session cookie and `X-CSRF-Token` |
| Path | `id`: request UUID |
| Body | `{ "recipientId": "<uuid>" }`, the id of a request recipient (from `GET /requests/:id` → `recipients[].id`), **not** the contact id |

```ts
interface EmailLinkBody { recipientId: string }
interface EmailLinkResponse { queued: true }
```
```json
{ "queued": true }
```

To find recipients, use the existing request detail: `GET /requests/:id` returns

```ts
recipients: { id: string; contactId: string; name: string; email: string; activeLinks: number; lastAccessAt: string | null }[]
```

**Behavior**

- `202` means the email was created and, in production, the first attempt already happened.
- Only contacts with portal access are emailed.
- A blocked address results in a history row with `deliveryStatus: "suppressed"` and no email.

**Errors**

| Status | Code | When |
|---|---|---|
| 404 | `NOT_FOUND` | Request (or recipient) not found, or outside scope ("Request not found", "Recipient not found") |
| 409 | `CONFLICT` | The request is not open (draft, completed or cancelled) |
| 429 | `RESEND_TOO_SOON` | A link was emailed to this contact less than 2 minutes ago |
| 400 | `BAD_REQUEST` | `recipientId` missing or not a UUID |

Related link endpoints (no email is sent):
- `POST /requests/:id/links` with `{ recipientId }` returns `{ url: string; expiresAt: string }` once, for copying.
- `POST /requests/:id/links/revoke` returns `{ revoked: number }`.

---

## 7. Manual reminders and reminder history

### `POST /reminders/:requestId/send`

Sends a reminder now, to every contact with portal access, listing **only the documents still missing**. The type is `overdue_reminder` if the due date has passed in the organization's timezone, otherwise `upcoming_deadline`.

| | |
|---|---|
| Permissions | `reminders.manage`, plus client scope |
| Headers | Session cookie and `X-CSRF-Token` |
| Path | `requestId`: request UUID |
| Body | None |

```ts
interface ManualReminderResponse { pending: number }  // number of required documents still missing
```
```json
{ "pending": 3 }
```

**Errors**

| Status | Code | When |
|---|---|---|
| 404 | `NOT_FOUND` | Request not found or outside scope |
| 409 | `CONFLICT` | The request is not open: "This request is completed, so no reminder is needed" |
| 409 | `NOTHING_PENDING` | Nothing required is missing |
| 409 | `DUPLICATE_REMINDER` | Another manual reminder less than a minute ago |
| 409 | `CONFLICT` | "This client has no contact with portal access" |
| 429 | `TOO_MANY_REMINDERS` | 5 manual reminders for this request in the last 24 hours |

A manual reminder works without a worker. It is delivered immediately and is shown in both the reminder history and the email history.

### `GET /reminders/:requestId/history`

| | |
|---|---|
| Permissions | Any member, plus client scope |
| Headers | Session cookie |

```ts
interface ReminderHistoryItem {
  id: string;
  kind: 'auto' | 'manual';
  audience: 'client' | 'accountant';   // "accountant" = escalation notice to the assigned accountant
  offsetDays: number | null;           // schedule offset relative to the due date (negative = before); null for manual
  scheduledFor: string;                // ISO 8601
  status: 'scheduled' | 'queued' | 'sent' | 'skipped' | 'failed';
  pendingCount: number | null;         // missing documents when it was processed
  note: string | null;                 // why it was skipped or failed
  processedAt: string | null;
}
type ReminderHistoryResponse = ReminderHistoryItem[];  // oldest first; cancelled entries are left out
```
```json
[
  { "id": "1a2b3c4d-0000-4000-8000-000000000001", "kind": "auto", "audience": "client", "offsetDays": -3, "scheduledFor": "2026-12-04T09:00:00.000Z", "status": "sent", "pendingCount": 4, "note": null, "processedAt": "2026-12-04T09:00:41.000Z" },
  { "id": "1a2b3c4d-0000-4000-8000-000000000002", "kind": "manual", "audience": "client", "offsetDays": null, "scheduledFor": "2026-12-05T14:22:10.000Z", "status": "skipped", "pendingCount": null, "note": "The request is cancelled", "processedAt": "2026-12-05T14:22:11.000Z" }
]
```

This is not paginated. `status: "sent"` means the reminder email was accepted by the provider; the email's own delivery status is in `GET /email-logs?requestId=…&type=upcoming_deadline` (or `overdue_reminder`).

### `GET /reminders`

Lists open, unarchived requests with their reminder state.

| | |
|---|---|
| Permissions | Any member, plus client scope |
| Headers | Session cookie |

Query parameters:
- `page`, `pageSize`, `order` (see §2)
- `sort`: `dueDate`, `clientName`, `nextReminderAt`, `lastReminderAt` or `reminderCount`. Default: next reminder first, then due date
- `search`: request title or client name
- `clientId`, `assignedUserId` (UUIDs)
- `overdue`: `true` or `false`

`status`, `priority`, `archived`, `open` and the date filters are accepted by the shared validation but ignored here.

```ts
interface ReminderRow {
  requestId: string; requestTitle: string; clientId: string; clientName: string;
  dueDate: string;                // YYYY-MM-DD
  status: RequestStatus;          // an open status
  isOverdue: boolean;
  lastReminderAt: string | null;
  nextReminderAt: string | null;  // null while paused or when nothing is scheduled
  reminderCount: number;          // client reminders sent or queued
  maxReminders: number;
  pendingDocuments: string[];
  deliveryStatus: string | null;  // status of the latest client reminder: "queued" | "sent" | "skipped" | "failed". Not the email delivery status
  remindersPaused: boolean;
}
// Response: Page<ReminderRow>
```

### Pause and resume automatic reminders for one request

- `POST /reminders/:requestId/pause`
- `POST /reminders/:requestId/resume`

Both need `reminders.manage` and CSRF, and answer `204` with no body. They only affect automatic reminders; manual reminders still work while paused.

---

## 8. Email templates and previews

### `GET /email-templates`

Every email type, with the organization's customized text or the default.

| | |
|---|---|
| Permissions | Any member |
| Headers | Session cookie |

```ts
interface EmailTemplate { type: EmailType; label: string; subject: string; body: string; isCustomized: boolean; updatedAt: string | null }
type EmailTemplatesResponse = EmailTemplate[];  // all 16 types, in the order of EMAIL_TYPES
```
```json
[
  { "type": "document_request", "label": "Document request", "subject": "Document Request – {{accounting_period}}", "body": "Hello {{client_name}},\n\n{{company_name}} has requested the following documents for {{accounting_period}}:\n\n{{pending_documents}}\n\nPlease upload your documents securely using the button below. No account or password is needed.\n\n{{upload_link}}\n\nIf you have any questions, please contact your accounting firm.\n\nThank you,\n{{company_name}}", "isCustomized": false, "updatedAt": null },
  { "type": "upcoming_deadline", "label": "Upcoming deadline", "subject": "Gentle reminder: {{request_title}}", "body": "Hi {{client_name}}, … {{upload_link}} …", "isCustomized": true, "updatedAt": "2026-11-20T10:02:00.000Z" }
]
```

**Template variables** (`{{name}}`). Any other `{{…}}` is rejected:

| Variable | Meaning |
|---|---|
| `client_name` | Recipient name |
| `company_name` | Firm name |
| `accountant_name` | Assigned accountant |
| `request_title` | Request title |
| `accounting_period` | Accounting period |
| `due_date` | Due date |
| `pending_documents` | List of documents |
| `upload_link` | Secure link; becomes the button |
| `completion_percentage` | Submission progress |
| `link_expires` | When the secure link expires |
| `rejection_reason` | Reason a document was not accepted |
| `client_company` | Client company (staff emails) |
| `member_name` | New team member (staff emails) |

### `POST /email-templates/:type/preview`

Renders a subject and body with **sample data** and returns the full HTML. Nothing is sent or saved. Use it for live preview while editing.

| | |
|---|---|
| Permissions | Any member |
| Headers | Session cookie and `X-CSRF-Token` |
| Path | `type`: an `EmailType` (otherwise `404 NOT_FOUND`, "Email template not found") |
| Body | `{ subject: string (1–300), body: string (1–10000) }`, the text being edited |

```ts
interface TemplateBody { subject: string; body: string }
interface PreviewResponse { subject: string; html: string }
```
```json
{ "subject": "Document Request – December 2026", "html": "<!doctype html><html lang=\"en\"><head>…</head><body>…Upload Documents Securely…Powered by DocChase…</body></html>" }
```

**Notes**

- The preview does not check unknown variables or a missing `{{upload_link}}`; save and test do.
- Show the HTML in a sandboxed `<iframe srcdoc={html} sandbox="">`. Every dynamic value in it is escaped.
- The sample link points to `${WEB_URL}/portal/example`, which is not a real link.

### `POST /email-templates/:type/test`

Sends the rendered sample, with the subject prefixed `[Test] `, **only to the signed-in member's own email address**. No other recipient is possible.

| | |
|---|---|
| Permissions | `automation.manage` |
| Headers | Session cookie and `X-CSRF-Token` |
| Body | `TemplateBody` |

```ts
interface TestResponse { sentTo: string }
```
```json
{ "sentTo": "alex.rivera@riveraco.example" }
```

Errors:
- `400 BAD_REQUEST`: "Unknown variable: {{x}}", or "Keep {{upload_link}} in the body…" (`details[0].path = "body"`)
- `404 NOT_FOUND`: unknown type
- `503 MAIL_UNAVAILABLE`: the provider's safe message, for example "Email delivery is turned off (EMAIL_PROVIDER=disabled)"

Test emails are not written to email history.

### `PUT /email-templates/:type` · `DELETE /email-templates/:type`

- **Save** a customization (`automation.manage`, CSRF, body `TemplateBody`). Answers `204`.
  - Validation: no unknown variables, and `{{upload_link}}` required except for `request_completion` and `request_cancelled`. A failure gives `400` with `details[0].path = "body"`.
- **Reset** to the default (`automation.manage`, CSRF). Answers `204`.

---

## 9. Automated reminder settings

Settings are fully editable. Whether reminders are actually sent automatically depends on the backend having a worker, or an external scheduler calling the scheduler endpoint. On the current free Render deployment, automatic reminders, recurring requests and deadline notifications do **not** run unless that has been set up. There is no API to check this (§14).

### `GET /settings/reminder-rules` · `PUT /settings/reminder-rules`

The organization's default schedule for new requests.

| | GET | PUT |
|---|---|---|
| Permissions | Any member | `settings.manage` |
| Headers | Session cookie | Session cookie and `X-CSRF-Token` |

```ts
interface ReminderRules {
  clientOffsets: number[];          // days relative to the due date: -3 = 3 days before, 0 = due date, 2 = 2 days after. Each -60..120, at most 20
  escalationOffset: number | null;  // days after the due date when the assigned accountant is notified (0..120), or null for never
}
```
```json
{ "clientOffsets": [-3, -1, 0, 3, 7], "escalationOffset": 10 }
```

PUT takes the same body and answers `204`. Duplicate offsets are merged.

### `GET /settings` · `PATCH /settings`

The organization settings that affect email. PATCH needs `settings.manage` and CSRF, takes a partial body, and returns the full settings object.

```ts
interface OrganizationSettings {
  timezone: string; dateFormat: DateFormat; currency: string; financialYearStartMonth: number;
  emailSignature: string;          // ≤ 1000 chars, appended to client emails
  portalWelcomeMessage: string;
  portalTokenTtlDays: number;      // 1–180: how long emailed portal links stay valid (shown as "expires on …")
  defaultMaxFileSizeMb: number;
  reminderHour: number;            // 0–23, local hour automatic reminders are scheduled for
  excludeWeekends: boolean;        // move reminders off weekends
  maxReminders: number;            // 0–50, automatic reminders per request
  ocrEnabled: boolean; retentionMonths: number | null;
}
```

### Per request

`POST /requests` and `PUT /requests/:id` accept these fields, with the same meaning as above:
- `reminderOffsets: number[]` (default `[-3, -1, 0, 2, 5, 10]`)
- `escalationOffset: number | null`
- `excludeWeekends`
- `maxReminders`

Request templates accept `reminderOffsets` too. Pausing is per request (§7).

---

## 10. Notification preferences

### `PATCH /users/me/preferences`

| | |
|---|---|
| Permissions | Any member |
| Headers | Session cookie and `X-CSRF-Token` |
| Body | Partial: `{ theme?: 'light' \| 'dark' \| 'system'; mutedNotifications?: NotificationType[] }` |
| Response | `204` |

The current values are in `GET /auth/me` → `preferences: { theme, mutedNotifications }`.

```ts
type NotificationType =
  | 'document_uploaded' | 'request_submitted' | 'document_approved' | 'document_rejected' | 'client_comment'
  | 'deadline_approaching' | 'request_overdue' | 'member_assigned' | 'recurring_generated'
  | 'email_failed' | 'link_requested' | 'reminder_escalation';
```

**What this controls:**
- **In-app notifications** for the member in the current organization.
- **Email effect, only one:** muting `request_submitted` also stops the staff emails "New client submission" and "All documents received" for that member. No other email can be turned off per user.
- Client-facing emails can only be changed through templates, or stopped per request by pausing reminders.

---

## 11. Email-related notifications and analytics

### Failure notifications (in-app)

The backend creates a notification of type `email_failed` when:
- an email fails for good;
- a webhook reports a bounce, a complaint, a suppression or a failure.

It goes to the request's assigned accountant, or else to owners and admins.

- **Titles:** "Email could not be delivered", "An email bounced", "An email was reported as spam", "An email was not sent to a blocked address", "An email failed".
- **Body:** the recipient address and the reason.
- **Link:** `/requests/:id`, or `/email-templates?tab=history`.

Read them with the existing endpoints: `GET /notifications?unread=true&page=&pageSize=`, `GET /notifications/unread-count` (returns `{ count: number }`), `POST /notifications/:id/read` and `POST /notifications/read-all`.

### Analytics

There is no email analytics endpoint. What exists:

- **Counts by delivery status (workaround).** Call `GET /email-logs?deliveryStatus=<status>&pageSize=1` (optionally with `clientId`, `requestId` or `type`) and read `meta.total`. These are all-time counts: the history has no date filter.
- **Reminder metrics** (`reports.view`):
  - `GET /reports/metrics?from=YYYY-MM-DD&to=YYYY-MM-DD` includes `remindersSent` and `avgRemindersPerRequest`, among other request metrics.
  - `GET /reports/reminder-effectiveness?from=…&to=…` returns a reminder report. `format=csv|xlsx|pdf` downloads it.
  - `GET /reports` lists the reports with their formulas.

---

## 12. Retry vs resend vs reminder

| | Retry a failed email | Resend a document request | Send a reminder |
|---|---|---|---|
| Endpoint | `POST /email-logs/:id/retry` | `POST /requests/:id/links/email` | `POST /reminders/:requestId/send` |
| Starts from | One failed or cancelled **email** in history | A **request** and one **contact** | A **request** |
| Recipients | The same recipient as the failed email | The one contact chosen (`recipientId`) | Every contact of the request with portal access |
| Email type | The same type as the failed email (request, reminder, rejection, invitation, staff email…) | Always `document_request` | `upcoming_deadline` or `overdue_reminder` (by due date) |
| Content | Rebuilt from current data; a new link if it had one | Full checklist, due date and a **new** secure link | **Only the documents still missing**, with a new link |
| When it's allowed | Only failed or cancelled emails, address not blocked, request still open where relevant | Request open | Request open **and** something required is missing |
| Limits | Once per email per 5 minutes | Once per contact per 2 minutes | Once per minute; 5 per request per 24 hours |
| Permission | `requests.manage` or `automation.manage` | `requests.manage` | `reminders.manage` |
| Recorded as | A new email row (the failed row stays failed) | A new email row | A reminder history entry (`kind: "manual"`) and a new email row per contact |
| Typical use | "Send again" on a failed row in the history | "Email new link" when a client lost or never got the email | "Remind client" on a request waiting for documents |

**Automatic retries are a different thing.** Temporary failures are retried by the backend itself, up to 5 attempts, on the same row (`deliveryStatus: "pending"`, `attemptCount` going up). The frontend does nothing for these. Every automatic attempt of one message uses the same idempotency key and the same link, so it is never delivered twice. A staff retry is a deliberate new message.

---

## 13. Endpoints that are not for the frontend

| Endpoint | Purpose |
|---|---|
| `POST /webhooks/resend` | Called by Resend only, authenticated by its signature. Never call it from a browser |
| `POST /internal/automation/run` (old name `/internal/scheduler/tick`) | Called by an external scheduler with `Authorization: Bearer <scheduler secret>`. A secret must never reach the frontend. See `frontend-automation-api.md` |

### Emails sent as side effects of other endpoints

Show a "we've emailed…" message where useful:

| Action | Endpoint | Email |
|---|---|---|
| Register | `POST /auth/register` | Account verification |
| Verify email (first time) | `POST /auth/verify-email` | Welcome |
| Resend verification | `POST /auth/resend-verification` | Account verification. Answers `202 { "message": "Verification email sent." }` |
| Forgot password | `POST /auth/forgot-password` | Password reset, only if the account exists. Always `202`, so never say whether it existed |
| Reset password | `POST /auth/reset-password` | Password changed |
| Change password | `POST /auth/change-password` | Password changed |
| Invite member | `POST /team/invitations` | Team invitation |
| Resend invitation | `POST /team/invitations/:id/resend` | Team invitation (`204`) |
| Accept invitation | `POST /auth/invitations/accept` | "Invitation accepted" to the inviter |
| Send request | `POST /requests` with `send: true`, or `POST /requests/:id/send` | Document request to each contact with portal access |
| Cancel request | `POST /requests/:id/cancel` | Request cancelled (only if it had been sent) |
| Reject document | `POST /reviews/:id/reject` or `POST /reviews/:id/request-replacement` | Document rejection or resubmission request, with the reason |
| Client submits | `POST /portal/submit` (portal) | Submission confirmation to the client; new client submission or all documents received to staff |
| Last document approved | review endpoints | Request completion |

The auth endpoints are rate limited per IP; above the limit they answer `429 RATE_LIMITED`.

---

## 14. Missing features and workarounds

| Missing | Workaround now | What the backend would need |
|---|---|---|
| Email analytics (totals over time, delivery rate) | `meta.total` per `deliveryStatus` filter (all-time) | A summary endpoint with a date range |
| Date-range filter on history | Sort by `createdAt` and page | `from` and `to` parameters |
| List and unblock suppressed addresses | Show "blocked" from history statuses; unblocking needs an operator (`docs/email.md`) | Suppression endpoints, with a permission |
| Preview of an email that was actually sent | Show `body` (plain text, links redacted) from history | A rendered-history endpoint |
| Single email detail | Use the list item | `GET /email-logs/:id` |
| Per-user email preferences | Only `request_submitted` muting affects email | Per-type email preferences |
| Knowing whether automatic reminders run | Say in the UI that automatic reminders depend on server scheduling | A capabilities flag in `GET /auth/me` or `GET /settings` |
| Searching history by recipient name | Search by email or subject | Add `to_name` to the search |
| Accountants seeing emails with no client (invitations, staff emails) | Owners and admins see them | Not a gap: intended client scoping |

### Frontend copy to update

`src/features/automation/email-templates-page.tsx` still says "All mail is delivered to your local Mailpit inbox. Nothing leaves this computer." That is no longer true in production.
