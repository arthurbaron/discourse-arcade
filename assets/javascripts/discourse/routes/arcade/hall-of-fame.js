import { ajax } from "discourse/lib/ajax";
import DiscourseRoute from "discourse/routes/discourse";

export default class ArcadeHallOfFameRoute extends DiscourseRoute {
  async model() {
    return await ajax("/arcade/api/hall-of-fame.json");
  }

  titleToken() {
    return "Arcade hall of fame";
  }

  setupController(controller, model) {
    super.setupController(controller, model);
    controller.setup(model);
  }
}
