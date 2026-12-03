const Tournament = require('../models/Tournament');
const TournamentTeam = require('../models/TournamentTeam')
const Team = require('../models/Team')
const Stock = require('../models/Stock')
const StockUser = require('../models/StockEntry')
const User = require('../models/User')
const { v4: uuidv4 } = require('uuid');
const UserEntry = require('../models/UserEntry');
const Entry = require('../models/Entry');
const { sendEmail } = require('../util/sendEmail');
const { Op, QueryTypes } = require('sequelize');
const SequelizeInstance = require('../models/SequelizeInstance');

const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

const UserService = {
  users: async () => {
    return await User.findAll({ order: [['lastname', 'ASC'], ['firstname', 'ASC']] });
  },
  user: async email => {
    return await User.findOne({
      where: {
        email
      }
    });
  },
  updateUserCash: async (userId, cash) => {
      let isUpdated
      try {
          isUpdated = await User.update({cash: cash}, {
              where: {
                  id: userId
              }
          });
      } catch (error) {
          console.error("User for Tournament was not created.", error);
          throw new Error("User for Tournament was not created.");
      }
      return !!isUpdated
  },
  createUser: async (firstname, lastname, cash, email, username, phoneNumber) => {
    let user;
    let created;

    [user, created] = await User.findOrCreate({
      where: {
        email
      },
      defaults: {
        firstname,
        lastname,
        cash,
        email,
        username,
        phoneNumber
      }
    });

    const result = user ? user : created;

    return result;
  },
  usersByEntryId: async (entryId) => {
    const entry = await Entry.findOne({
      where: {
        id: entryId
      }
    });
    if(!entry) {
      throw new Error("Entry not found");
    }

    const userEntries = await UserEntry.findAll({
      where: {
        entryId: entry.id
      }
    });
    if(!userEntries) {
      throw new Error("User entries not found");
    }

    const userIds = userEntries.map(entry => entry.userId);

    const users = await User.findAll({
      where: {
        id: userIds
      }
    });

    return users;
  },
  updateUser: async (firstname, lastname, email, username, phoneNumber, notifyOnMessageBoard) => {
    const user = await User.findOne({
      where: {
        email
      }
    });
    if(!user) {
      throw new Error("User not found");
    }

    user.firstname = firstname;
    user.lastname = lastname;
    user.username = username;
    user.phoneNumber = phoneNumber;
    if (notifyOnMessageBoard !== undefined) {
      user.notifyOnMessageBoard = notifyOnMessageBoard;
    }
    await user.save();

    return user;
  },
  setUserAdmin: async (email, isAdmin) => {
    const user = await User.findOne({ where: { email } });
    if (!user) {
      throw new Error("User not found");
    }
    user.isAdmin = isAdmin;
    await user.save();
    return user;
  },
  sendEmailConfirmation: async (email) => {
    const user = await User.findOne({ where: { email } });
    if (!user) {
      throw new Error("User not found");
    }

    const token = uuidv4();
    user.emailConfirmationToken = token;
    await user.save();

    const confirmationLink = `https://fantasysportsstockexchange.com/confirm-email/${token}`;
    const message = `If this landed in your spam folder, please mark it "Not Spam" before clicking the link below - that helps make sure future emails from us reach your inbox.<br/><br/><a href="${confirmationLink}">Confirm your email</a>`;

    return await sendEmail(email, 'Confirm Your Email', message);
  },
  confirmEmail: async (token) => {
    const user = await User.findOne({ where: { emailConfirmationToken: token } });
    if (!user) {
      throw new Error("This confirmation link is invalid or has already been used");
    }

    user.emailConfirmedAt = new Date();
    user.emailConfirmationToken = null;
    await user.save();

    return user;
  },
  // Called once per login from Login.vue. Also counts as "seen".
  recordLogin: async (email) => {
    const now = new Date();
    const [count] = await User.update(
      {
        lastLoginAt: now,
        lastSeenAt: now,
        loginCount: SequelizeInstance.literal('loginCount + 1')
      },
      { where: { email }, silent: true }
    );
    return count > 0;
  },
  // Called on every authenticated GraphQL request. The WHERE clause makes it a
  // no-op unless the stored value is older than the throttle window, so most
  // requests cost one small UPDATE that matches no rows.
  touchLastSeen: async (email) => {
    if (!email) return;
    const now = new Date();
    const cutoff = new Date(now.getTime() - LAST_SEEN_THROTTLE_MS);
    await User.update(
      { lastSeenAt: now },
      {
        where: {
          email,
          [Op.or]: [{ lastSeenAt: null }, { lastSeenAt: { [Op.lt]: cutoff } }]
        },
        silent: true
      }
    );
  },
  isAdminEmail: async (email) => {
    if (!email) return false;
    const user = await User.findOne({ where: { email }, attributes: ['isAdmin'] });
    return !!(user && user.isAdmin);
  },
  // One row per user with login info plus activity derived from existing
  // tables. Trades are counted per portfolio the user co-owns (Transaction
  // has no userId), grouped by groupId so a multi-team trade counts once.
  userActivity: async () => {
    const rows = await SequelizeInstance.query(`
      SELECT
        u.id, u.firstname, u.lastname, u.email, u.username, u.isAdmin,
        u.createdAt, u.lastLoginAt, u.loginCount, u.lastSeenAt,
        (SELECT COUNT(DISTINCT ue.entryId) FROM UserEntry ue WHERE ue.userId = u.id) AS portfolioCount,
        (SELECT COUNT(DISTINCT e.tournamentId)
           FROM UserEntry ue JOIN Entry e ON e.id = ue.entryId
          WHERE ue.userId = u.id) AS exchangeCount,
        (SELECT COUNT(DISTINCT t.groupId)
           FROM UserEntry ue JOIN \`Transaction\` t ON t.entryId = ue.entryId
          WHERE ue.userId = u.id) AS tradeCount,
        (SELECT MAX(t.createdAt)
           FROM UserEntry ue JOIN \`Transaction\` t ON t.entryId = ue.entryId
          WHERE ue.userId = u.id) AS lastTradeAt,
        (SELECT COUNT(*) FROM TournamentMessage m WHERE m.userId = u.id) AS messageCount,
        (SELECT MAX(m.createdAt) FROM TournamentMessage m WHERE m.userId = u.id) AS lastMessageAt
      FROM User u
      ORDER BY COALESCE(u.lastSeenAt, u.lastLoginAt) DESC, u.lastname ASC, u.firstname ASC
    `, { type: QueryTypes.SELECT });

    const iso = d => (d ? new Date(d).toISOString() : null);
    return rows.map(r => ({
      ...r,
      isAdmin: !!r.isAdmin,
      loginCount: Number(r.loginCount) || 0,
      portfolioCount: Number(r.portfolioCount) || 0,
      exchangeCount: Number(r.exchangeCount) || 0,
      tradeCount: Number(r.tradeCount) || 0,
      messageCount: Number(r.messageCount) || 0,
      createdAt: iso(r.createdAt),
      lastLoginAt: iso(r.lastLoginAt),
      lastSeenAt: iso(r.lastSeenAt),
      lastTradeAt: iso(r.lastTradeAt),
      lastMessageAt: iso(r.lastMessageAt)
    }));
  }
};

module.exports = UserService;
