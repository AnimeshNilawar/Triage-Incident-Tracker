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

// People are picked by email. An empty string or null means "unassigned".
const assigneeEmail = z.union([
  z.string().trim().toLowerCase().email('Assignee email must be valid'),
  z.literal(''),
  z.null(),
]);

const incidentParams = z.object({ id: objectId });

const createIncidentBody = z.object({
  title,
  description,
  severity: severity.default('medium'),
  service,
  team: objectId,
  assigneeEmail: assigneeEmail.optional(),
});

// Status moves go through the workflow endpoints, so `status` (and any other
// unknown field) is rejected here rather than silently ignored.
const updateIncidentBody = z
  .object({
    title,
    description,
    severity,
    service,
    assigneeEmail,
    message: z.string().trim().max(200, 'Message must be at most 200 characters'),
  })
  .partial()
  .strict();

const listIncidentsQuery = z.object({
  status: status.optional(),
  severity: severity.optional(),
  service: z.string().trim().max(60).optional(),
  team: objectId.optional(),
  assignee: z.union([objectId, z.literal('me'), z.literal('none')]).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { incidentParams, createIncidentBody, updateIncidentBody, listIncidentsQuery };
