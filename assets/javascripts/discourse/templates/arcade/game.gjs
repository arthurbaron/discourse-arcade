import { fn } from "@ember/helper";
import { on } from "@ember/modifier";
import { LinkTo } from "@ember/routing";
import ArcadeFrame from "../../components/arcade-frame";

export default <template>
  <div class="arcade-game-page">
    <div class="arcade-game-head">
      <LinkTo @route="arcade.index" class="arcade-back">Back to the arcade</LinkTo>
      <h1>{{@controller.game.name}}</h1>
      {{#if @controller.game.tagline}}
        <p class="arcade-game-tagline">{{@controller.game.tagline}}</p>
      {{/if}}
    </div>

    <div class="arcade-game-layout">
      <div class="arcade-game-main">
        {{! The arcade-frame class now lives inside the component, since it is
            what positions the canvas and the overlay rather than anything this
            page chose. }}
        <ArcadeFrame
          @game={{@controller.game}}
          @onScore={{@controller.scoreSaved}}
        />

        <div class="arcade-stats">
          <div class="arcade-stat">
            <span class="arcade-stat-label">
              {{if @controller.isAllTime "Best ever" "Best this month"}}
            </span>
            <span class="arcade-stat-value">
              {{if @controller.shownBest @controller.shownBest "-"}}
            </span>
          </div>
          <div class="arcade-stat">
            <span class="arcade-stat-label">
              {{if @controller.isAllTime "All-time rank" "Rank this month"}}
            </span>
            <span class="arcade-stat-value">
              {{if @controller.shownRank @controller.shownRank "-"}}
            </span>
          </div>
          <div class="arcade-stat">
            <span class="arcade-stat-label">Plays</span>
            <span
              class="arcade-stat-value"
            >{{@controller.game.plays_count}}</span>
          </div>
        </div>
      </div>

      <aside class="arcade-game-side">
        <h2 class="arcade-side-title">
          Leaderboard
          {{#if @controller.period}}
            {{#unless @controller.isAllTime}}
              <span
                class="arcade-side-period"
              >{{@controller.period.label}}</span>
            {{/unless}}
          {{/if}}
        </h2>

        <div
          class="arcade-lb-tabs"
          role="group"
          aria-label="Leaderboard period"
        >
          <button
            type="button"
            class="arcade-lb-tab {{unless @controller.isAllTime 'is-active'}}"
            aria-pressed={{if @controller.isAllTime "false" "true"}}
            {{on "click" (fn @controller.showTab "month")}}
          >This month</button>
          <button
            type="button"
            class="arcade-lb-tab {{if @controller.isAllTime 'is-active'}}"
            aria-pressed={{if @controller.isAllTime "true" "false"}}
            {{on "click" (fn @controller.showTab "allTime")}}
          >All time</button>
        </div>

        {{#if @controller.isAllTime}}
          {{#if @controller.hasShownScores}}
            <ol class="arcade-leaderboard arcade-leaderboard-all-time">
              {{#each @controller.allTimeLeaderboard as |entry|}}
                <li class="arcade-lb-row {{if entry.is_you 'is-you'}}">
                  <span class="arcade-lb-rank">{{entry.rank}}</span>
                  {{#if entry.avatar_url}}
                    <img
                      class="arcade-avatar"
                      src={{entry.avatar_url}}
                      alt=""
                      width="24"
                      height="24"
                    />
                  {{/if}}
                  <span class="arcade-lb-name">{{entry.username}}</span>
                  <span class="arcade-lb-score">{{entry.score}}</span>
                  {{#if @controller.canModerate}}
                    <button
                      type="button"
                      class="arcade-lb-remove"
                      title="Remove this score"
                      {{on "click" (fn @controller.removeScore entry)}}
                    >×</button>
                  {{/if}}
                </li>
              {{/each}}
            </ol>
          {{else}}
            <p class="arcade-empty">No scores yet. Be the first.</p>
          {{/if}}
        {{else}}
          {{#if @controller.recordToBeat}}
            <p class="arcade-record-line">
              To beat this month
              <strong>{{@controller.recordToBeat.score}}</strong>
              by
              {{@controller.recordToBeat.username}}
            </p>
          {{/if}}

          {{#if @controller.hasScores}}
            <ol class="arcade-leaderboard">
              {{#each @controller.leaderboard as |entry|}}
                <li class="arcade-lb-row {{if entry.is_you 'is-you'}}">
                  <span class="arcade-lb-rank">{{entry.rank}}</span>
                  {{#if entry.avatar_url}}
                    <img
                      class="arcade-avatar"
                      src={{entry.avatar_url}}
                      alt=""
                      width="24"
                      height="24"
                    />
                  {{/if}}
                  <span class="arcade-lb-name">{{entry.username}}</span>
                  <span class="arcade-lb-score">{{entry.score}}</span>
                  {{#if @controller.canModerate}}
                    <button
                      type="button"
                      class="arcade-lb-remove"
                      title="Remove this score"
                      {{on "click" (fn @controller.removeScore entry)}}
                    >×</button>
                  {{/if}}
                </li>
              {{/each}}
            </ol>
          {{else}}
            <p class="arcade-empty">No scores yet this month. Be the first.</p>
            {{#if @controller.lastMonthWinner}}
              <p class="arcade-record-line">
                Last month
                {{@controller.lastMonthWinner.username}}
                won with
                <strong>{{@controller.lastMonthWinner.score}}</strong>
              </p>
            {{/if}}
          {{/if}}

          {{! Outlives every reset, so a great score stays in view after its month
        is over. Always shown, even when this month's leader holds it: it was
        once hidden in that case to avoid repeating a name, and that left four
        games with nowhere the record could be found. }}
          {{#if @controller.allTimeRecord}}
            <p class="arcade-record-line arcade-all-time">
              All-time record
              <strong>{{@controller.allTimeRecord.score}}</strong>
              by
              {{@controller.allTimeRecord.username}}
            </p>
          {{/if}}
        {{/if}}
      </aside>
    </div>
  </div>
</template>
