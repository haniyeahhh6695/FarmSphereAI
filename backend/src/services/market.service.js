/**
 * MarketService — Pluggable market price provider backed by MandiService (AGMARKNET).
 */

const mandiService = require('./mandi.service');

async function getPrices(commodity, state, district) {
  return mandiService.getMandiPrices({ commodity, state, district });
}

module.exports = {
  ...mandiService,
  getPrices
};
