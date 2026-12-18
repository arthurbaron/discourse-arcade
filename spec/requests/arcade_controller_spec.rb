# frozen_string_literal: true

require "rails_helper"

RSpec.describe ArcadeController do
  fab!(:player) { Fabricate(:user) }
  fab!(:rival) { Fabricate(:user) }
  fab!(:moderator) { Fabricate(:moderator) }

  # min_run_seconds 0 keeps the happy-path specs from having to backdate runs.
  let!(:game) do
    ArcadeGame.create!(
      slug: "testgame",
      name: "Test Game",
      entry_path: "testgame/index.html",
      score_direction: "high",
      score_unit: "points",
      max_plausible_score: 10_000,
      min_run_seconds: 0,
    )
  end

  before { SiteSetting.arcade_enabled = true }

  def start_run(as:)
    sign_in(as)
    post "/arcade/api/games/#{game.slug}/runs.json"
    expect(response.status).to eq(200)
    response.parsed_body["token"]
  end

  def submit(token, score)
    post "/arcade/api/runs/#{token}.json", params: { score: score }
  end

  describe "authentication" do
    it "refuses anonymous access to the game list" do
      get "/arcade/api/games.json"
      expect(response.status).to eq(403)
    end

    it "refuses anonymous run requests" do
      post "/arcade/api/games/#{game.slug}/runs.json"
      expect(response.status).to eq(403)
    end
  end

  describe "#index" do
    it "lists enabled games with your best and the record holder" do
      token = start_run(as: player)
      submit(token, 500)

      get "/arcade/api/games.json"
      expect(response.status).to eq(200)

      entry = response.parsed_body["games"].find { |g| g["slug"] == game.slug }
      expect(entry["your_best"]).to eq(500)
      expect(entry["record"]["username"]).to eq(player.username)
      expect(entry["record"]["score"]).to eq(500)
    end

    it "hides disabled games" do
      game.update!(enabled: false)
      sign_in(player)

      get "/arcade/api/games.json"
      expect(response.parsed_body["games"].map { |g| g["slug"] }).not_to include(game.slug)
    end

    it "stamps thumbnails, so a redrawn image reaches year-cached browsers" do
      game.update!(thumbnail: "testgame.svg")
      sign_in(player)

      get "/arcade/api/games.json"

      entry = response.parsed_body["games"].find { |g| g["slug"] == game.slug }
      expect(entry["thumbnail_url"]).to end_with("?v=#{ArcadeAssetsVersion.current}")
    end
  end

  describe "#start_run" do
    it "issues a token" do
      expect(start_run(as: player)).to be_present
      expect(ArcadeRun.last.user_id).to eq(player.id)
    end

    it "404s on an unknown game" do
      sign_in(player)
      post "/arcade/api/games/nope/runs.json"
      expect(response.status).to eq(404)
    end
  end

  describe "#submit_score" do
    it "stores a score and reports it as a personal best" do
      token = start_run(as: player)
      submit(token, 1234)

      expect(response.status).to eq(200)
      body = response.parsed_body
      expect(body["score"]).to eq(1234)
      expect(body["is_personal_best"]).to eq(true)
      expect(body["your_rank"]).to eq(1)
      expect(ArcadeScore.count).to eq(1)
    end

    it "does not call a lower score a personal best" do
      first = start_run(as: player)
      submit(first, 900)

      second = start_run(as: player)
      submit(second, 400)

      body = response.parsed_body
      expect(body["is_personal_best"]).to eq(false)
      expect(body["your_best"]).to eq(900)
    end

    it "refuses a token that was already redeemed" do
      token = start_run(as: player)
      submit(token, 100)
      submit(token, 9_000)

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/already has a score/)
      expect(ArcadeScore.count).to eq(1)
    end

    it "refuses someone else's token" do
      token = start_run(as: player)

      sign_in(rival)
      submit(token, 100)

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/belongs to someone else/)
    end

    it "refuses an unknown token" do
      sign_in(player)
      submit("deadbeef", 100)

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/Unknown run/)
    end

    it "refuses a score above the plausible ceiling" do
      token = start_run(as: player)
      submit(token, 10_001)

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/plausible range/)
      expect(ArcadeScore.count).to eq(0)
    end

    it "refuses a negative score" do
      token = start_run(as: player)
      submit(token, -5)

      expect(response.status).to eq(422)
      expect(ArcadeScore.count).to eq(0)
    end

    it "refuses a non-numeric score" do
      token = start_run(as: player)
      submit(token, "9999; drop table")

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/whole number/)
    end

    it "refuses a score that arrived faster than the game allows" do
      game.update!(min_run_seconds: 30)
      token = start_run(as: player)
      submit(token, 500)

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/quicker than the game allows/)
    end

    # Several games end legitimately in about a second, and a run that scored
    # nothing has nothing to fake. Rejecting those threw real play away and
    # accused the player of forging it.
    it "accepts a scoreless run however quick it was" do
      game.update!(min_run_seconds: 30)
      token = start_run(as: player)
      submit(token, 0)

      expect(response.status).to eq(200)
      expect(response.parsed_body["score"]).to eq(0)
      expect(ArcadeScore.count).to eq(1)
    end

    it "refuses an expired token" do
      token = start_run(as: player)
      ArcadeRun.find_by(token: token).update!(created_at: 4.hours.ago)
      submit(token, 500)

      expect(response.status).to eq(422)
      expect(response.parsed_body["error"]).to match(/expired/)
    end
  end

  describe "#show" do
    it "ranks one row per player, best score first" do
      # player scores twice, so only their best may appear
      submit(start_run(as: player), 300)
      submit(start_run(as: player), 800)
      submit(start_run(as: rival), 500)

      sign_in(player)
      get "/arcade/api/games/#{game.slug}.json"

      body = response.parsed_body
      rows = body["leaderboard"]

      expect(rows.length).to eq(2)
      expect(rows.map { |r| r["score"] }).to eq([800, 500])
      expect(rows.map { |r| r["username"] }).to eq([player.username, rival.username])
      expect(rows.first["rank"]).to eq(1)
      expect(body["your_best"]).to eq(800)
      expect(body["your_rank"]).to eq(1)
    end

    it "ranks ascending for a low-score-wins game" do
      game.update!(score_direction: "low")
      submit(start_run(as: player), 90)
      submit(start_run(as: rival), 30)

      sign_in(player)
      get "/arcade/api/games/#{game.slug}.json"

      body = response.parsed_body
      expect(body["leaderboard"].map { |r| r["score"] }).to eq([30, 90])
      expect(body["your_rank"]).to eq(2)
    end

    it "hands the frame the assets version it stamps onto the game URL" do
      sign_in(player)
      get "/arcade/api/games/#{game.slug}.json"

      expect(response.parsed_body["game"]["assets_version"]).to eq(ArcadeAssetsVersion.current)
    end
  end

  describe "#destroy_score" do
    it "lets staff remove a score and drops it off the board" do
      submit(start_run(as: player), 800)
      score_id = ArcadeScore.last.id

      sign_in(moderator)
      delete "/arcade/api/scores/#{score_id}.json"

      expect(response.status).to eq(200)
      expect(response.parsed_body["leaderboard"]).to eq([])
      expect(ArcadeScore.find(score_id).rejected).to eq(true)
    end

    it "refuses a normal user" do
      submit(start_run(as: player), 800)
      score_id = ArcadeScore.last.id

      sign_in(rival)
      delete "/arcade/api/scores/#{score_id}.json"

      expect(response.status).to eq(403)
      expect(ArcadeScore.find(score_id).rejected).to eq(false)
    end
  end

  describe "when the plugin is disabled" do
    it "404s" do
      SiteSetting.arcade_enabled = false
      sign_in(player)

      get "/arcade/api/games.json"
      expect(response.status).to eq(404)
    end
  end

  # The board resets on the 1st by looking at a different window. Nothing is
  # deleted, which is what these check from the outside: last month's score is
  # gone from this month's board and still very much alive everywhere else.
  describe "monthly boards" do
    fab!(:third) { Fabricate(:user) }

    before { freeze_time Time.utc(2026, 10, 15, 12, 0) }

    def backdated(user, value, at:)
      run = ArcadeRun.issue!(user, game)
      ArcadeScore.create!(
        user_id: user.id,
        arcade_game_id: game.id,
        arcade_run_id: run.id,
        score: value,
        created_at: at,
      )
    end

    let(:last_month) { Time.utc(2026, 9, 20, 12, 0) }

    it "shows only this month on the board, and keeps last month and all time" do
      backdated(rival, 9_000, at: last_month)
      backdated(player, 300, at: 1.hour.ago)

      sign_in(player)
      get "/arcade/api/games/#{game.slug}.json"
      body = response.parsed_body

      expect(body["leaderboard"].map { |e| e["username"] }).to eq([player.username])
      expect(body["your_best"]).to eq(300)
      expect(body["your_rank"]).to eq(1)

      expect(body["all_time_record"]["username"]).to eq(rival.username)
      expect(body["all_time_record"]["score"]).to eq(9_000)
      expect(body["last_month_winner"]["username"]).to eq(rival.username)
      expect(body["period"]).to include("key" => "2026-10", "label" => "October 2026")

      # The "All time" tab: last month's score is still on it, ranked first.
      expect(body["all_time_leaderboard"].map { |e| e["username"] }).to eq(
        [rival.username, player.username],
      )
      expect(body["your_best_all_time"]).to eq(300)
      expect(body["your_rank_all_time"]).to eq(2)
    end

    it "gives the card this month's best and this month's leader" do
      backdated(player, 9_000, at: last_month)
      backdated(rival, 100, at: 1.hour.ago)

      sign_in(player)
      get "/arcade/api/games.json"
      entry = response.parsed_body["games"].find { |g| g["slug"] == game.slug }

      expect(entry["your_best"]).to be_nil
      expect(entry["record"]["username"]).to eq(rival.username)
      expect(entry["all_time_record"]["username"]).to eq(player.username)
      expect(entry["all_time_record"]["score"]).to eq(9_000)
      expect(response.parsed_body["period"]["season_label"]).to eq("2026/27")
    end

    # A first score of the month is always the month's best, so calling it a
    # personal best would announce one on the 1st of every month.
    it "tells a best-this-month apart from a real personal best" do
      backdated(player, 9_000, at: last_month)

      submit(start_run(as: player), 50)
      body = response.parsed_body
      expect(body["is_month_best"]).to eq(true)
      expect(body["is_personal_best"]).to eq(false)

      submit(start_run(as: player), 9_500)
      body = response.parsed_body
      expect(body["is_month_best"]).to eq(true)
      expect(body["is_personal_best"]).to eq(true)
      expect(body["all_time_record"]["score"]).to eq(9_500)
    end

    # The trophy marks a record nobody has beaten, so a month resetting never
    # takes it away. This month's leader gets the top of the board instead.
    it "keeps the trophy with the all-time record holder" do
      backdated(rival, 9_000, at: last_month)
      backdated(player, 10, at: 1.hour.ago)
      ArcadeRecordHolders.clear!

      expect(ArcadeRecordHolders.for_user(rival.id)).to eq([game.name])
      expect(ArcadeRecordHolders.for_user(player.id)).to eq([])
    end
  end

  describe "#season" do
    fab!(:third) { Fabricate(:user) }

    before { freeze_time Time.utc(2026, 10, 15, 12, 0) }

    it "returns the standings and marks your own row" do
      [[player, 30], [rival, 20], [third, 10]].each do |user, value|
        run = ArcadeRun.issue!(user, game)
        ArcadeScore.create!(
          user_id: user.id,
          arcade_game_id: game.id,
          arcade_run_id: run.id,
          score: value,
          created_at: 1.hour.ago,
        )
      end
      ArcadeRecordHolders.clear!

      sign_in(rival)
      get "/arcade/api/season.json"
      expect(response.status).to eq(200)

      body = response.parsed_body
      expect(body["label"]).to eq("2026/27")
      expect(body["standings"].map { |r| [r["username"], r["points"]] }).to eq(
        [[player.username, 10], [rival.username, 7], [third.username, 5]],
      )
      expect(body["standings"].map { |r| r["is_you"] }).to eq([false, true, false])
    end

    it "is for signed-in members only" do
      get "/arcade/api/season.json"
      expect(response.status).to eq(403)
    end
  end

  describe "#hall_of_fame" do
    fab!(:third) { Fabricate(:user) }

    before { freeze_time Time.utc(2026, 12, 18, 12, 0) }

    def score_for(user, value, at:, on: game)
      run = ArcadeRun.issue!(user, on)
      ArcadeScore.create!(
        user_id: user.id,
        arcade_game_id: on.id,
        arcade_run_id: run.id,
        score: value,
        created_at: at,
      )
    end

    # The whole point: a record set months ago is still the record, whatever
    # this month's board says.
    it "names the all-time holder, not this month's leader" do
      score_for(rival, 9_000, at: Time.utc(2026, 9, 12, 20, 0))
      score_for(player, 300, at: 1.hour.ago)

      sign_in(player)
      get "/arcade/api/hall-of-fame.json"
      expect(response.status).to eq(200)

      record = response.parsed_body["records"].find { |r| r["slug"] == game.slug }
      expect(record["username"]).to eq(rival.username)
      expect(record["score"]).to eq(9_000)
      expect(record["held_since"]).to eq("2026-09-12")
      expect(record["days_held"]).to eq(97)
      expect(record["is_you"]).to eq(false)
    end

    it "gives a tied record to whoever got there first" do
      score_for(third, 500, at: 2.days.ago)
      score_for(rival, 500, at: 5.days.ago)

      sign_in(rival)
      get "/arcade/api/hall-of-fame.json"

      record = response.parsed_body["records"].first
      expect(record["username"]).to eq(rival.username)
      expect(record["is_you"]).to eq(true)
    end

    it "leaves out games nobody has played and games that are switched off" do
      off =
        ArcadeGame.create!(
          slug: "offgame",
          name: "Off Game",
          entry_path: "offgame/index.html",
          max_plausible_score: 10_000,
          enabled: false,
        )
      score_for(player, 100, at: 1.day.ago, on: off)

      sign_in(player)
      get "/arcade/api/hall-of-fame.json"
      expect(response.parsed_body["records"]).to eq([])
    end

    it "is for signed-in members only" do
      get "/arcade/api/hall-of-fame.json"
      expect(response.status).to eq(403)
    end
  end
end
