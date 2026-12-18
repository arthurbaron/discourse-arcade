import { tracked } from "@glimmer/tracking";
import Controller from "@ember/controller";

// "12 September 2026". The server sends a plain date, already in the arcade's
// own zone, so this only has to spell it out.
function formatDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// How long a record has stood is half the honour, so it is spelled out rather
// than left as a date to do sums with.
function formatDays(days) {
  if (days <= 0) {
    return "set today";
  }
  return days === 1 ? "1 day" : `${days} days`;
}

export default class ArcadeHallOfFameController extends Controller {
  @tracked records = [];

  setup(model) {
    this.records = (model.records || []).map((record) => ({
      ...record,
      heldSince: formatDate(record.held_since),
      daysLabel: formatDays(record.days_held),
    }));
  }

  get hasRecords() {
    return this.records.length > 0;
  }
}
