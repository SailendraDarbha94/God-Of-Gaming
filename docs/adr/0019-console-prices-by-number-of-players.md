# 0019. Console prices by number of players

Date: 2026-12-26
Status: Accepted

## Context

A tier had one price: so much for a station for an hour, however many people play on it. That fits a PC. It does not fit a console, where two to four people share a screen and cafes charge more for each of them:

- GameBiller, billing software for gaming cafes, counts up to four controllers to a PS5 and says that two, three and four players are typically charged about 1.8, 2.5 and 3.2 times the price for one ([how to price sessions](https://www.gamebiller.com/blog/how-to-price-gaming-cafe-sessions-in-india), a vendor, updated 26 October 2026, read 26 December 2026).
- The market research has cafes that charge "₹150 + ₹50 per extra controller", and others from ₹150 for one player to ₹300 for four (`owner_player_voice.md`, `market_economics.md`).

With one price, the app quotes four people on one PS5 at ₹120 an hour ₹240 for two hours, and the desk asks for about ₹770. Surprise bills are named among the reasons first-timers do not come back, so the plan said not to pledge such a tier at all (open decision 7 of iteration 2). That would keep most consoles out of the app. The founder accepted the recommendation to settle this half of the decision before M4, on 26 December 2026.

The options were:

1. A price for one player and an amount for each further one. It cannot state 1.8, 2.5 and 3.2 times.
2. One set of multipliers for every cafe. Cafes set their own prices, and none would match.
3. A tier for each number of players ("PS5, 2 players"). A station belongs to one tier, so the same console could not be in all of them, and availability would be wrong.
4. A price for each number of players on one station, set by the cafe. It states every scheme found, since each of them comes down to at most four amounts.

## Decision

- A tier may have group rates: the price of one station for an hour with 2, 3 and 4 players on it. With them, the tier's hourly rate is the price for one player. Without them nothing changes: one price a station, whoever plays.
- Only kinds that players share have them: `ps5`, `xbox`, `switch` and `other` (PS4 is `other`). More players never cost less, so the hourly rate is still the lowest price of the tier, which `from_hourly_rate_paise` and search results rely on.
- A cafe that allows fewer than four on a console leaves out the higher prices, and the app then books no more players than there are prices for.
- `create_booking` takes the number of players. It is required where the tier has group rates and refused where it has none (`GG015`), so a client that did not know how a tier is priced cannot book it for a wrong amount.
- Players are spread over the stations as evenly as they go: five on two consoles are priced as three and two. Each station is rounded to a paisa on its own, and the total is their sum.
- A booking copies the group rates and the number of players with the hourly rate, so it can always say what it costs and why.
- The cafe sees the number of players and the total. It is a count, not a person, so ADR 0017 holds.
- Weekend prices stay out. The evidence on them conflicts, and they are decided after ten visits (open decision 7).

## Consequences

- A cafe that charges by the player has to say so in its listing. The app cannot tell from one price that there should be more, and would quote too little. The visit checklist asks (`docs/spec/iteration-2/07-launch.md`, visit step 6).
- A squad cannot choose an uneven split, such as four on one console and one on the other. Where each further player adds less than the one before, the uneven split can be the cheaper one: at Pixel Den's sample prices, ₹630 an hour for four and one against ₹645 for three and two. If squads ask for it, `create_booking` needs the players per station in place of one number.
- Changing the number of players means releasing the hold and booking again, as for the number of seats.
- If more people turn up than were booked, that is between them and the desk. The board shows how many were booked.
- More than four on one station needs a new check on the table and a new limit in `LISTING_RULES`.
- Weekend prices would come on top of these: every price would then need a second one. That is a reason to decide them on evidence.
- No app is in a store yet, so no installed client books without the new parameter.
