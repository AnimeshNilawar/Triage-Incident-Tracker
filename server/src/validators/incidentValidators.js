const { z } = require('zod');
const { objectId } = require('./common');
const Incident = require('../models/Incident');

const oneOf = (values, label) =>
  z.enum(values, { errorMap: () => ({ message: `${label} must be one of: ${values.join(', ')}` }) });

const severity = oneOf(Incident.SEVERITIES, 'Severity');
const status = oneOf(Incident.STATUSES, 'Status');

const title = z
  .string({ required_error: 'Title is required' })
  .trim()
  .min(3, 'Title must be at least 3 characters')
  .max(120, 'Title must be at most 120 characters');
const description = z
  .string({ required_error: 'Description is required' })
  .trim()
  .min(1, 'Description is required')
  .max(5000, 'Description must be at most 5000 characters');
const service = z
  .string({ required_error: 'Service is required' })
  .trim()
  .min(1, 'Service is required')
  .max(60, 'Service must be at most 60 characters');

// People are picked by email. An empty list means "unassigned".
const assigneeEmails = z
  .array(z.string().trim().toLowerCase().email('Assignee email must be valid'))
  .transform((emails) => [...new Set(emails)])
  .refine(
    (emails) => emails.length <= Incident.MAX_ASSIGNEES,
    `An incident can have at most ${Incident.MAX_ASSIGNEES} assignees`
  );

const incidentParams = z.object({ id: objectId });

const createIncidentBody = z.object({
  title,
  description,
  severity: severity.default('medium'),
  service,
  team: objectId,
  assigneeEmails: assigneeEmails.optional(),
});

// Status moves go through the workflow endpoints, so `status` (and any other
// unknown field) is rejected here rather than silently ignored.
const updateIncidentBody = z
  .object({
    title,
    description,
    severity,
    service,
    assigneeEmails,
    message: z.string().trim().max(200, 'Message must be at most 200 characters'),
  })
  .partial()
  .strict();

const longText = (label) =>
  z.string().trim().max(5000, `${label} must be at most 5000 characters`);

const proposeBody = z.object({
  rootCause: z
    .string({ required_error: 'Root cause is required' })
    .trim()
    .min(1, 'Root cause is required')
    .max(5000, 'Root cause must be at most 5000 characters'),
  resolutionNotes: longText('Resolution notes').default(''),
});

const reason = z.string({ required_error: 'Give a reason' }).trim().max(500, 'Reason must be at most 500 characters');
const rejectBody = z.object({ reason: reason.min(1, 'Give a reason') });
const reopenBody = z.object({ reason: reason.default('') });

const escalateBody = z.object({
  managerEmail: z
    .string({ required_error: 'Choose a manager' })
    .trim()
    .toLowerCase()
    .email('Choose a manager'),
  reason: reason.default(''),
});

const emptyBody = z.object({});

const commentBody = z.object({
  body: z
    .string({ required_error: 'Write a comment first' })
    .trim()
    .min(1, 'Write a comment first')
    .max(2000, 'Comment must be at most 2000 characters'),
});

// Comments and timeline: newest first, continuing after the id in `before`.
const feedQuery = z.object({
  before: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const version = z.coerce.number({ invalid_type_error: 'Must be a version number' }).int().min(1);
const versionParams = z.object({ id: objectId, version });
const historyQuery = z.object({
  before: version.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const diffQuery = z.object({ from: version, to: version });
const revertBody = z.object({
  message: z.string().trim().max(200, 'Message must be at most 200 characters').default(''),
});

const listIncidentsQuery = z.object({
  // 'unresolved' stands for every status that still needs work.
  status: oneOf([...Incident.STATUSES, 'unresolved'], 'Status').optional(),
  severity: severity.optional(),
  service: z.string().trim().max(60).optional(),
  team: objectId.optional(),
  assignee: z.union([objectId, z.literal('me'), z.literal('none')]).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  incidentParams,
  createIncidentBody,
  updateIncidentBody,
  proposeBody,
  rejectBody,
  reopenBody,
  emptyBody,
  escalateBody,
  commentBody,
  feedQuery,
  versionParams,
  historyQuery,
  diffQuery,
  revertBody,
  listIncidentsQuery,
};
