const { MongoMemoryReplSet } = require('mongodb-memory-server');

// One in-memory replica set for the whole run. It is a replica set, not a
// standalone server, so the services can use transactions.
module.exports = async () => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  globalThis.__MONGO_REPLSET__ = replSet;
  process.env.MONGO_TEST_URI = replSet.getUri();
};
