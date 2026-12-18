import { LinkTo } from "@ember/routing";
import icon from "discourse/ui-kit/helpers/d-icon";

export default <template>
  <div class="arcade-index">
    <div class="arcade-head">
      {{! A real emoji rather than a sprite icon, to match Bookie's heading. }}
      <h1><span class="arcade-head-emoji">🎮</span> Arcade</h1>
      <p class="arcade-intro">
        {{#if @controller.period}}
          Leaderboards for
          <strong>{{@controller.period.label}}</strong>. They reset on the 1st,
          and every month counts towards the season.
        {{else}}
          Beat the high score. Every score is tied to your account.
        {{/if}}
      </p>
      <div class="arcade-head-links">
        {{#if @controller.period}}
          <LinkTo @route="arcade.season" class="arcade-season-link">
            {{icon "trophy"}}
            Season
            {{@controller.period.season_label}}
            standings
          </LinkTo>
        {{/if}}
        <LinkTo @route="arcade.hall-of-fame" class="arcade-fame-link">
          {{icon "crown"}}
          Hall of fame
        </LinkTo>
      </div>
    </div>

    {{#if @controller.hasGames}}
      <div class="arcade-grid">
        {{#each @controller.games as |game|}}
          <LinkTo @route="arcade.game" @model={{game.slug}} class="arcade-card">
            <div class="arcade-card-art">
              {{#if game.thumbnail_url}}
                <img src={{game.thumbnail_url}} alt="" />
              {{else}}
                <span class="arcade-card-art-fallback">{{game.name}}</span>
              {{/if}}
            </div>

            <div class="arcade-card-body">
              <h3 class="arcade-card-title">{{game.name}}</h3>
              {{#if game.tagline}}
                <p class="arcade-card-tagline">{{game.tagline}}</p>
              {{/if}}

              <div class="arcade-card-meta">
                <span class="arcade-chip">
                  Your best
                  <strong>{{if game.your_best game.your_best "-"}}</strong>
                </span>

                {{#if game.record}}
                  <span class="arcade-chip arcade-chip-record">
                    {{#if game.record.avatar_url}}
                      <img
                        class="arcade-avatar"
                        src={{game.record.avatar_url}}
                        alt=""
                        width="20"
                        height="20"
                      />
                    {{/if}}
                    {{game.record.username}}
                    <strong>{{game.record.score}}</strong>
                  </span>
                {{/if}}
              </div>

              {{#if game.all_time_record}}
                <p class="arcade-card-record">
                  All-time record
                  <strong>{{game.all_time_record.score}}</strong>
                  by
                  {{game.all_time_record.username}}
                </p>
              {{/if}}
            </div>
          </LinkTo>
        {{/each}}
      </div>
    {{else}}
      <p class="arcade-empty">No games have been added yet.</p>
    {{/if}}

    {{! Last in the DOM on purpose. On a phone that is exactly where it belongs,
    at the foot of the page, and on a desktop one absolute rule lifts it to the
    top right beside the heading. Rendering it twice and hiding one copy would
    put the same link in the page twice for anything reading the markup. }}
    {{#if @controller.isAdmin}}
      <LinkTo @route="arcade.stats" class="arcade-stats-link">
        {{icon "chart-bar"}}
        Statistics
      </LinkTo>
    {{/if}}
  </div>
</template>
