const { z } = require('zod');
const { objectId } = require('./common');
const Membership = require('../models/Membership');

const role = z.enum(Membership.TEAM_ROLES, {
  errorMap: () => ({ message: `Role must be one of: ${Membership.TEAM_ROLES.join(', ')}` }),
});

const email = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Email must be valid');

const teamParams = z.object({ id: objectId });
const memberParams = z.object({ id: objectId, userId: objectId });

const createTeamBody = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name must be at most 60 characters'),
  description: z.string().trim().max(500, 'Description must be at most 500 characters').default(''),
  teamLeadEmail: email,
});

const addMemberBody = z.object({ email, role });
const changeRoleBody = z.object({ role });

module.exports = { teamParams, memberParams, createTeamBody, addMemberBody, changeRoleBody };
