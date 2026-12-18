# frozen_string_literal: true

# The catalogue lives here rather than in an admin screen: adding a game means
# shipping its files, so it is a deploy anyway. Re-running this task updates
# metadata in place and never touches existing scores.
#
# min_run_seconds is the shortest a run can be and still have put points on the
# board, so it only ever applies to a score above zero. The first values here
# were guesses several times too high, which rejected ordinary play and told
# people their scores were fake.
ARCADE_GAMES = [
  {
    slug: "2048",
    name: "2048",
    tagline: "Slide tiles together and chase a bigger number.",
    entry_path: "twentyfortyeight/index.html",
    thumbnail: "twentyfortyeight.svg",
    score_direction: "high",
    score_unit: "points",
    max_plausible_score: 400_000,
    min_run_seconds: 2,
    position: 1,
  },
  {
    slug: "snake",
    name: "Snake",
    tagline: "Eat, grow, and try not to run into yourself.",
    entry_path: "snake/index.html",
    thumbnail: "snake.svg",
    score_direction: "high",
    score_unit: "points",
    # A perfect board is 321 pieces of food at 10 points each.
    max_plausible_score: 4_000,
    min_run_seconds: 1,
    position: 2,
  },
  {
    slug: "breakout",
    name: "Breakout",
    tagline: "Clear the wall. Every level the ball gets quicker.",
    entry_path: "breakout/index.html",
    thumbnail: "breakout.svg",
    score_direction: "high",
    score_unit: "points",
    max_plausible_score: 100_000,
    min_run_seconds: 2,
    position: 3,
  },
  {
    slug: "penalty",
    name: "Penalty",
    tagline: "Beat the keeper on timing and placement. Three lives.",
    entry_path: "penalty/index.html",
    thumbnail: "penalty.svg",
    score_direction: "high",
    score_unit: "goals",
    max_plausible_score: 500,
    min_run_seconds: 2,
    position: 4,
  },
  {
    slug: "keepie",
    name: "Keepie Uppie",
    tagline: "Keep the ball off the floor. One miss and you are out.",
    entry_path: "keepie/index.html",
    thumbnail: "keepie.svg",
    score_direction: "high",
    score_unit: "touches",
    max_plausible_score: 2_000,
    min_run_seconds: 1,
    position: 5,
  },
  {
    slug: "dribble",
    name: "Dribble",
    tagline: "Weave through the defenders for as long as you can.",
    entry_path: "dribble/index.html",
    thumbnail: "dribble.svg",
    score_direction: "high",
    score_unit: "metres",
    max_plausible_score: 100_000,
    min_run_seconds: 1,
    position: 6,
  },
  {
    slug: "holdtheline",
    name: "Hold the Line",
    tagline: "Thin out the formation before it reaches you.",
    entry_path: "holdtheline/index.html",
    thumbnail: "holdtheline.svg",
    score_direction: "high",
    score_unit: "points",
    max_plausible_score: 200_000,
    min_run_seconds: 2,
    position: 7,
  },
  {
    slug: "recall",
    name: "Recall",
    tagline: "Watch the sequence, repeat it, and watch it grow.",
    entry_path: "recall/index.html",
    thumbnail: "recall.svg",
    score_direction: "high",
    score_unit: "rounds",
    # A very good player reaches the twenties from memory.
    max_plausible_score: 100,
    min_run_seconds: 1,
    position: 8,
  },
  {
    slug: "intercept",
    name: "Intercept",
    tagline: "Blow the incoming out of the sky. Ammo runs out.",
    entry_path: "intercept/index.html",
    thumbnail: "intercept.svg",
    score_direction: "high",
    score_unit: "points",
    # The standing record was 479,200 against a ceiling of 500,000, so the next
    # good run would have been refused as implausible.
    #
    # The curve now rises to wave 78 and the per-kill multiplier stops there, so
    # clearing every wave with all six cities intact up to that point is worth
    # 6.7M. Past it the game pays a flat rate for waves that no longer ask more,
    # which needs roughly fourteen kills per shot to survive at all.
    #
    # Set well above that rather than snugly against it. This guard exists to
    # reject a tampered client posting an absurd number, not to adjudicate
    # superhuman play, and a false rejection is the worse failure: it throws away
    # a real run and tells the player their score was fake.
    max_plausible_score: 25_000_000,
    min_run_seconds: 2,
    position: 9,
  },
  {
    slug: "debris",
    name: "Debris",
    # Arrives switched off, so it appears in the admin list and gets turned on
    # by hand rather than showing up on the arcade the moment it deploys.
    enabled: false,
    tagline: "Break the rocks, and fight your own momentum.",
    entry_path: "debris/index.html",
    thumbnail: "debris.svg",
    score_direction: "high",
    score_unit: "points",
    max_plausible_score: 500_000,
    min_run_seconds: 2,
    position: 10,
  },
  {
    slug: "darts",
    name: "Darts",
    # Ships switched off, like every game since the admin toggle: it appears in
    # the admin list and gets turned on by hand. Position 13 leaves room for the
    # games still on their own branches.
    enabled: false,
    tagline: "Fifteen darts. The treble is thin and its neighbours are cruel.",
    entry_path: "darts/index.html",
    thumbnail: "darts.svg",
    score_direction: "high",
    score_unit: "points",
    # That simulation was wrong, and players proved it. It said the best of
    # 60,000 skilled runs was 740 of 900 before bonuses, so 1,150 was safely out
    # of reach. It modelled a player who guesses with a timing error; the real
    # game rewards a player who learns a fixed rhythm, and once learned there is
    # no error left. Driven against the real page, perfect timing throws fifteen
    # trebles out of fifteen, every time. The record reached 980 and 1,150 was
    # about to become a wall several people stood on.
    #
    # Sudden death removes the ceiling: past 1,000 the sweep starts somewhere
    # random and its grid coarsens each extra visit. Measured over fourteen runs
    # by a tracker with perfect reactions, that gives a median of 1,750 and a best
    # of 2,440, and surviving ten extra visits (3,620) is about two chances in a
    # hundred billion. 10,000 leaves that alone with room to spare, because a
    # false rejection throws away a real run and this guard is only here to
    # refuse a tampered client posting an absurd number.
    max_plausible_score: 10_000,
    min_run_seconds: 5,
    position: 13,
  },
  {
    slug: "stack",
    name: "Stack",
    # Ships switched off, like every game since the admin toggle.
    enabled: false,
    tagline: "Drop each slab dead centre, or lose what hangs over.",
    entry_path: "stack/index.html",
    thumbnail: "stack.svg",
    score_direction: "high",
    score_unit: "layers",
    # Simulated: an expert averages 63 layers with a best of 79. A perfect
    # tap-bot, run against the real game rather than guessed at, dies at layer
    # 192, because once the forgiveness margin is gone the discrete sweep cannot
    # land exactly on centre. 300 sits clear of that. The headroom is deliberate:
    # this was once set 3 layers above a misremembered bot figure, which is no
    # margin at all for a number that moves whenever the sweep is retuned.
    max_plausible_score: 300,
    # One good drop is one point and can happen inside a second, so this stays
    # low. Guessing high here is what once told people their real scores were
    # fake.
    min_run_seconds: 1,
    position: 14,
  },
  {
    slug: "boxingday",
    name: "Boxing Day",
    # Seasonal: switched on by hand for the holidays, off again afterwards.
    enabled: false,
    tagline: "Every chimney wants a box.",
    entry_path: "boxingday/index.html",
    thumbnail: "boxingday.webp",
    score_direction: "high",
    score_unit: "presents",
    # Simulated against the real game: a bot with perfect timing that also
    # corrects for the wind averages 89 presents, with a best of 444 over 300
    # runs. A good human-like player (timing off by two frames on average)
    # has a median of 39 and a best of 93. The perfect bot's scores tail off
    # like a coin that keeps landing heads, so 2,000 is out of reach for
    # anything but a tampered client.
    max_plausible_score: 2_000,
    # A delivery can land about a second into the run, so this stays low, as
    # with Stack.
    min_run_seconds: 1,
    position: 15,
  },
].freeze

desc "Create or update the arcade game catalogue"
task "arcade:seed" => :environment do
  ARCADE_GAMES.each do |attrs|
    game = ArcadeGame.find_or_initialize_by(slug: attrs[:slug])

    # enabled is deliberately excluded from the update. It is set once, when the
    # game is created, and never touched again, so re-seeding after a rebuild
    # cannot undo what an admin switched off. Everything else is refreshed.
    game.assign_attributes(attrs.except(:slug, :enabled))
    game.enabled = attrs.fetch(:enabled, true) if game.new_record?
    game.save!

    state = game.enabled ? "on" : "off"
    puts "#{game.persisted? ? "ok" : "failed"}  #{game.slug.ljust(12)} #{state}"
  end

  puts "\n#{ArcadeGame.listed.count} game(s) live."
end

desc "List arcade games with their score counts"
task "arcade:list" => :environment do
  ArcadeGame.order(position: :asc).each do |game|
    state = game.enabled ? "enabled" : "disabled"
    puts format(
           "%-14s %-10s %4d scores  %s",
           game.slug,
           state,
           game.arcade_scores.accepted.count,
           game.play_url,
         )
  end
end
