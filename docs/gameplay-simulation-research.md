# Gridlock AFA watchable gameplay research

Gridlock AFA should use a **stateful drive-and-play simulation**, expose the coach's decision at each user-controlled snap, and animate both teams against the same resolved play. A separate quick-sim action should run that same engine to completion and retain the full play log. This design matches how real football is structured and how current football games expose coach-mode play calling, while keeping visual movement a presentation of the simulation rather than a second, contradictory result generator.

## What football simulation models need to represent

A football snap is conditional on the situation before it starts. NFL play-by-play and expected-points tooling uses field position, down, yards to go, time, score context, and timeouts. The NFL's expected-points model also values a scoring event against the expected possession awarded to the opponent, rather than treating the points scored as the whole value of the play.[1] NFL player tracking captures location, speed, distance, and acceleration, and derives formations, coverage, routes, expected rushing yards, completion probability, and win probability.[2]

A practical franchise-game engine therefore needs a state transition for each snap: select the offensive and defensive concepts, resolve the outcome using team/player strengths and the situation, then update possession, field position, down, distance, clock, score, and statistics. The 2022 NFLSimulatoR paper demonstrates this approach with sampled real play-by-play outcomes conditional on down, distance, and field position; its drive simulator repeatedly updates the state and samples the next play. It also evaluates decisions such as going for it on fourth down and changing run/pass rates.[3] Gridlock AFA's rules-based engine is a design choice rather than an empirical resampling engine, but it already uses the same sequential drive structure and explicit situation state.

The visual replay should be tied to the resolved snap. A renderer can show offense and defense simultaneously, draw formation and route/run intent, move the ball, and keep the play result tied to the engine's yardage and possession change. The NFL's own tracking description supports treating movement as a useful layer for explaining formations, routes, coverage, and outcomes.[2] Gridlock AFA will use a stylized top-down view, not claim real tracking precision.

## How commercial football games frame the coach experience

EA's Madden 27 playbook guide describes playbooks as the set of offensive and defensive plays available to a team. It recommends multiple concepts across situations, such as inside and outside runs, quick passes, middle and sideline routes, deep shots, and defensive pressure and coverage answers. It recommends testing several formations and having reliable answers for short yardage, third down, and the red zone.[4] That supports a categorized playbook with several named choices and formation labels instead of the current one-click generic run/pass choice.

EA's Madden 27 gameplay deep dive describes Coach Mode as a mode where the user manages pre-snap decisions and CPU handles post-snap action. It frames the experience around planning, sequencing, situational football, and adaptive response to tendencies. The College Football 27 article likewise distinguishes a coach's pre-snap control from AI-controlled post-snap execution.[5] [6] Those are useful product patterns, not a claim about proprietary code. Gridlock AFA's coach mode can preserve the user's choice at the snap while its deterministic game engine resolves the result.

The NFL rulebook establishes the state transitions that matter most to a play caller: downs, series of downs, free kicks, game timing, scoring, and overtime are separate rules domains.[7] Gridlock AFA should keep those state transitions in the engine, not duplicate them in the UI or renderer.

## Findings from the current Gridlock AFA implementation

- `gameday/engine.js` already resolves games snap by snap and emits play events in its generator. Its live wrapper currently consumes several play events before returning to the app, so normal advances can skip a large part of the game instead of yielding one watchable snap at a time.
- `js/live-game.js` already shows both teams' scores and a play feed, but its small drive chart is not a simultaneous on-field view of both teams moving through each snap.
- `gameday/replay.js` already draws 11 offense and 11 defense markers, but those positions are synthetic and the defense mostly holds formation. The playbook data file contains several named formations and routes, but `index.html` does not load `gameday/playbook.js`.
- The franchise hub already has a quick-sim button and a “Sim to end” action. Quick sim should remain available as the fast alternative; it should not produce a different game model from the watchable mode.

## Implementation decisions

1. Make live-game advancement yield once per completed play. Preserve fourth-down and point-after decisions as separate pauses. This is required for faithful play-by-play and avoids jumping over one team's snaps.
2. Load the existing playbook data and expose several run and pass concepts with formation names, then include defensive calls when the user is coaching the defense. Map these choices to the engine's existing call families so ratings, matchups, turnovers, clock, and scoring continue to resolve in one place.
3. Add a field view to the live-game screen. Animate both teams from named formations and route/run concepts, and use the resolved play's start spot, end spot, and result. Keep the existing text feed and box score as readable companions.
4. Keep Quick Sim and “Sim to end” as low-friction alternatives using the same engine. Retain a complete play log so a quick-sim game can still be reviewed one snap at a time.
5. Make accessible controls, mobile layout, pause/step/drive/end actions, and deterministic test seeds part of the feature. Treat the renderer as presentation: it must never alter the engine's completed result.

## References

[1]: https://nflfastr.com/reference/calculate_expected_points.html "nflfastR expected-points documentation"
[2]: https://operations.nfl.com/game-operations-logistics/technology/performance-tracking-data-next-gen-stats "NFL performance tracking data and Next Gen Stats"
[3]: https://arxiv.org/abs/2102.01846 "Simulation-based decision making in the NFL using NFLSimulatoR"
[4]: https://help.ea.com/en/articles/madden-nfl/madden-playbooks-guide/ "EA Madden NFL playbooks guide"
[5]: https://www.ea.com/games/madden-nfl/madden-nfl-27/news/madden-27-gameplay "EA Madden NFL 27 gameplay deep dive"
[6]: https://www.ea.com/games/ea-sports-college-football/college-football-27/news/college-football-27-gameplay "EA College Football 27 gameplay deep dive"
[7]: https://operations.nfl.com/rules-officiating/2026-nfl-rulebook "NFL 2026 official rulebook"
