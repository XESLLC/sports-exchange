'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('User', 'lastLoginAt', {
      type: Sequelize.DATE,
      allowNull: true
    });
    await queryInterface.addColumn('User', 'loginCount', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0
    });
    await queryInterface.addColumn('User', 'lastSeenAt', {
      type: Sequelize.DATE,
      allowNull: true
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('User', 'lastLoginAt');
    await queryInterface.removeColumn('User', 'loginCount');
    await queryInterface.removeColumn('User', 'lastSeenAt');
  }
};
