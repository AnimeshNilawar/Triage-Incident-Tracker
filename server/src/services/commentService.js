const mongoose = require('mongoose');
const Comment = require('../models/Comment');
const activityService = require('./activityService');
const policy = require('../policies/incidentPolicy');
const paginateFeed = require('../utils/paginateFeed');
const { ForbiddenError } = require('../utils/AppError');

const AUTHOR = { path: 'author', select: 'name email' };

function listComments(incident, { before, limit }) {
  return paginateFeed(Comment, { incident: incident._id }, { before, limit, populate: AUTHOR });
}

async function addComment({ user, membership, incident, body }) {
  if (!policy.canComment(user, membership)) {
    throw new ForbiddenError('Viewers cannot comment');
  }
  let comment;
  await mongoose.connection.transaction(async (session) => {
    [comment] = await Comment.create([{ incident: incident._id, author: user._id, body: body.body }], {
      session,
    });
    await activityService.log({ incident: incident._id, actor: user._id, type: 'commented' }, session);
  });
  return comment.populate(AUTHOR);
}

module.exports = { listComments, addComment };
