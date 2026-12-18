# frozen_string_literal: true

# Boxing Day is a lead: the sleigh holds still, the town scrolls underneath, and
# a present has to be let go before its chimney arrives. Three misses end the
# run, ten deliveries in a row win one back.
#
# Two rules here are invisible from outside and easy to break without noticing.
# One bad drop must cost exactly one life: the present that lands on a roof,
# not that and then the house passing undelivered as well. And the streak has
# to actually return a life, or the counter on screen is a promise the game
# does not keep.
#
# Balance, simulated against the real game: a bot with perfect timing that also
# corrects for the wind averages 89 presents with a best of 444 over 300 runs, a
# good human-like player 39, a casual one 18. Every run ends, perfect play
# included, which is what the plausibility ceiling is set against.

require "rails_helper"

RSpec.describe "Boxing Day", type: :system do
  fab!(:player) { Fabricate(:user) }

  let(:theme) { "bg=%23ffffff&fg=%23222222&accent=%230088cc&muted=%238f8f8f&low=%23e9e9e9" }

  before do
    sign_in(player)
    visit "/plugins/discourse-arcade/games/boxingday/index.html?#{theme}"
    expect(page).to have_css("#stage")
  end

  def state
    page.evaluate_script("window.BoxingDay.state()")
  end

  def wait_for(seconds = 40)
    (seconds * 10).times do
      return true if yield
      sleep 0.1
    end
    false
  end

  # A player who leads every chimney exactly, wind included, and leaves the
  # naughty houses alone. With skip set, it lets the first house go by on
  # purpose, to start the run one life down.
  def play_well(skip_first: false)
    page.execute_script(<<~JS)
      window.__skipFirst = #{skip_first};
      window.__timer = setInterval(function () {
        var s = window.BoxingDay.state();
        if (!s.alive) { clearInterval(window.__timer); return; }
        if (s.present) { return; }
        if (window.__skipFirst && s.lives === 3) { return; }
        var c = s.config;
        var h = s.houses.find(function (x) {
          return !x.naughty && !x.delivered && !x.passed && x.chimneyX > c.sleighX - 0.03;
        });
        if (!h) { return; }
        var fall = Math.sqrt(2 * (h.chimneyTop - (c.sleighY + 0.01 + c.present / 2)) / c.gravity);
        var drift = s.wind * 1.2 * fall;
        if (h.chimneyX - (c.sleighX - 0.035 + drift) <= fall * s.speed + s.speed / 2) {
          document.getElementById("stage").dispatchEvent(new PointerEvent("pointerdown", {
            clientX: 10, clientY: 10, pointerId: 1, pointerType: "touch",
            bubbles: true, cancelable: true
          }));
        }
      }, 8);
    JS
  end

  it "delivers presents down the chimneys and keeps the score in step" do
    play_well
    expect(wait_for { state["score"] >= 6 }).to eq(true)

    result = state
    expect(result["lives"]).to eq(3)
    expect(find("#score").text.to_i).to eq(result["score"])
  end

  it "wins a lost life back after ten deliveries in a row" do
    play_well(skip_first: true)

    expect(wait_for { state["lives"] == 2 && state["score"] >= 1 }).to eq(true)
    expect(wait_for(60) { state["streak"] >= 10 }).to eq(true)

    result = state
    expect(result["lives"]).to eq(3)
    expect(result["score"]).to be >= 10
  end

  def tap
    page.execute_script(<<~JS)
      document.getElementById("stage").dispatchEvent(new PointerEvent("pointerdown", {
        clientX: 10, clientY: 10, pointerId: 1, pointerType: "touch",
        bubbles: true, cancelable: true
      }));
    JS
  end

  it "lets you try again after a present dropped far too early" do
    # Dropped at once, the present lands in the snow well before the first
    # house arrives. That house is still in reach, so it stays open.
    tap
    expect(wait_for { state["lives"] == 2 }).to eq(true)
    expect(state["houses"].first["passed"]).to eq(false)

    play_well
    expect(wait_for { state["score"] >= 1 }).to eq(true)
    expect(state["houses"].first["delivered"]).to eq(true)
    expect(state["lives"]).to eq(2)
  end

  it "charges one life, not two, for a present that lands on the roof" do
    # Let go a little too late, the chimney has slipped past by the time the
    # present comes down, and it lands on that house's roof.
    page.execute_script(<<~JS)
      window.__timer = setInterval(function () {
        var s = window.BoxingDay.state();
        if (s.present || s.lives < 3) { clearInterval(window.__timer); return; }
        var h = s.houses[0];
        if (h.chimneyX - (s.config.sleighX - 0.035) <= h.lead - 0.035) {
          clearInterval(window.__timer);
          document.getElementById("stage").dispatchEvent(new PointerEvent("pointerdown", {
            clientX: 10, clientY: 10, pointerId: 1, pointerType: "touch",
            bubbles: true, cancelable: true
          }));
        }
      }, 8);
    JS

    expect(wait_for { state["lives"] == 2 }).to eq(true)
    expect(state["houses"].first["passed"]).to eq(true)

    # Now let that house scroll past the sleigh. It is already settled, so it
    # must not take a second life on its way by.
    expect(wait_for { state["houses"].first["chimneyX"] < 0.15 }).to eq(true)
    expect(state["lives"]).to eq(2)
  end

  describe "the naughty list" do
    # Waits for the forced naughty house to appear and returns its index.
    def naughty_index
      index = nil
      wait_for { index = state["houses"].index { |h| h["naughty"] } }
      index
    end

    it "lets a dark house go by for free" do
      page.execute_script("window.BoxingDay.forceNaughtyNext()")
      play_well

      index = naughty_index
      expect(index).not_to be_nil
      expect(
        wait_for(60) do
          h = state["houses"].find { |x| x["naughty"] }
          h.nil? || h["passed"]
        end,
      ).to eq(true)

      result = state
      expect(result["lives"]).to eq(3)
      expect(result["score"]).to be >= 1
    end

    it "costs a life to drop a present down a naughty chimney" do
      page.execute_script("window.BoxingDay.forceNaughtyNext()")
      expect(naughty_index).not_to be_nil

      # The good player looks after the ordinary houses; this second hand
      # aims at the naughty one, with the same lead.
      play_well
      page.execute_script(<<~JS)
        window.__naughtyTimer = setInterval(function () {
          var s = window.BoxingDay.state();
          if (!s.alive || s.present) { return; }
          var h = s.houses.find(function (x) { return x.naughty && !x.passed; });
          if (!h) { clearInterval(window.__naughtyTimer); return; }
          var c = s.config;
          var fall = Math.sqrt(2 * (h.chimneyTop - (c.sleighY + 0.01 + c.present / 2)) / c.gravity);
          if (h.chimneyX - (c.sleighX - 0.035 + s.wind * 1.2 * fall) <= fall * s.speed + s.speed / 2) {
            clearInterval(window.__naughtyTimer);
            document.getElementById("stage").dispatchEvent(new PointerEvent("pointerdown", {
              clientX: 10, clientY: 10, pointerId: 1, pointerType: "touch",
              bubbles: true, cancelable: true
            }));
          }
        }, 8);
      JS

      expect(wait_for(60) { state["lives"] < 3 }).to eq(true)
      result = state
      expect(result["lives"]).to eq(2)
      expect(result["houses"].find { |h| h["naughty"] }["passed"]).to eq(true)
    end
  end
end
