import { LinkTo } from "@ember/routing";
import icon from "discourse/ui-kit/helpers/d-icon";

export default <template>
  <div class="arcade-fame-page">
    <div class="arcade-game-head">
      <LinkTo @route="arcade.index" class="arcade-back">Back to the arcade</LinkTo>
      <h1>Hall of fame</h1>
      <p class="arcade-game-tagline">
        The all-time record on every game. Beat one and your name goes up here.
      </p>
    </div>

    {{#if @controller.hasRecords}}
      <div class="arcade-fame-grid">
        {{#each @controller.records as |record|}}
          <LinkTo
            @route="arcade.game"
            @model={{record.slug}}
            class="arcade-fame-card {{if record.is_you 'is-you'}}"
          >
            <div class="arcade-fame-game">
              {{#if record.thumbnail_url}}
                <img
                  class="arcade-fame-thumb"
                  src={{record.thumbnail_url}}
                  alt=""
                />
              {{/if}}
              <span class="arcade-fame-game-name">{{record.name}}</span>
            </div>

            <div class="arcade-fame-holder">
              <img
                class="arcade-fame-avatar"
                src={{record.avatar_url}}
                alt=""
                width="72"
                height="72"
              />
              <span class="arcade-fame-crown">{{icon "crown"}}</span>
            </div>

            <span class="arcade-fame-name">{{record.username}}</span>
            <span class="arcade-fame-score">
              {{record.score}}
              <span class="arcade-fame-unit">{{record.score_unit}}</span>
            </span>
            <span class="arcade-fame-since">
              Held since
              {{record.heldSince}}
              ·
              {{record.daysLabel}}
            </span>
          </LinkTo>
        {{/each}}
      </div>
    {{else}}
      <p class="arcade-empty">No records yet. Play a game and be the first.</p>
    {{/if}}
  </div>
</template>
