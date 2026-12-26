const { phases, offline } = require('../duo'), me = process.env.OSY_WHO;
module.exports = offline(me, 'sync-duo', phases(me, 'sync-duo', 'duo_').steps);
