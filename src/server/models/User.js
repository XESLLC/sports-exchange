const { DataTypes } = require('sequelize');
const { v4: uuidv4 } = require('uuid');

const SequelizeInstance = require('./SequelizeInstance');

const User = SequelizeInstance.define('User', {
  id: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
    defaultValue:  DataTypes.UUIDV4
  },
  firstname: {
    type: DataTypes.STRING,
    allowNull: false
  },
  lastname: {
    type: DataTypes.STRING,
    allowNull: false
  },
  // users belong to only one tournament?
  // tournamentId: {
  //     type: DataTypes.STRING,
  //     allowNull: true
  // },
  // cash for a single user doesnt make sense
  // don't we need cash for each tournament? unless each user only has one source of cash for all tournaments, if that's the case, how do we handle tournament entries with multiple owners?
  cash: {
      type: DataTypes.FLOAT,
      allowNull: true
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false
  },
  username: {
    type: DataTypes.STRING,
    allowNull: false
  },
  phoneNumber: {
    type: DataTypes.STRING,
    allowNull: true
  },
  notifyOnMessageBoard: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  isAdmin: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  emailConfirmationToken: {
    type: DataTypes.STRING,
    allowNull: true
  },
  emailConfirmedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // Activity tracking: lastLoginAt/loginCount are set by the recordLogin
  // mutation (called from Login.vue); lastSeenAt is bumped by the GraphQL
  // context on any authenticated request, at most once per few minutes.
  lastLoginAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  loginCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  lastSeenAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  freezeTableName: true
});

module.exports = User;
