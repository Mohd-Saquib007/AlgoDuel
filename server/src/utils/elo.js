/**
 * Standard Elo rating system.
 *
 * Expected score for player A against player B:
 *   E_A = 1 / (1 + 10 ^ ((R_B - R_A) / 400))
 *
 * New rating:
 *   R_A' = R_A + K * (S_A - E_A)
 *
 * For a 1v1 winner/loser match, S_winner = 1 and S_loser = 0, and since
 * E_winner + E_loser === 1, the winner's gain and the loser's loss end up
 * being the exact same magnitude when both players share the same K-factor.
 * That keeps a single "ratingChange" value meaningful for both sides.
 */

const DEFAULT_K_FACTOR = 32;
const MIN_RATING = 100;

/**
 * Probability that player A beats player B, given their current ratings.
 */
function getExpectedScore(ratingA, ratingB) {
    return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

/**
 * Picks a K-factor based on experience so newer players' ratings move
 * faster while veteran ratings stabilize. Mirrors common chess-Elo
 * conventions, adapted to battlesPlayed instead of tournament games.
 */
function getKFactor(battlesPlayed = 0) {
    if (battlesPlayed < 10) return 40; // provisional players settle faster
    if (battlesPlayed < 30) return 32;
    return 24; // experienced players see smaller swings
}

/**
 * Computes the post-match ratings for a winner/loser pair.
 *
 * @param {number} winnerRating - winner's rating before the match
 * @param {number} loserRating - loser's rating before the match
 * @param {object} [options]
 * @param {number} [options.kFactor] - override the K-factor directly
 * @param {number} [options.winnerBattlesPlayed] - used to derive K-factor if kFactor isn't passed
 * @returns {{ winnerNewRating: number, loserNewRating: number, ratingChange: number, expectedWinner: number, expectedLoser: number }}
 */
function calculateEloRatings(winnerRating, loserRating, options = {}) {
    const kFactor =
        options.kFactor ?? getKFactor(options.winnerBattlesPlayed ?? 0);

    const expectedWinner = getExpectedScore(winnerRating, loserRating);
    const expectedLoser = 1 - expectedWinner;

    // Winner gained (1 - expectedWinner) * K; loser loses the identical
    // amount since expectedWinner + expectedLoser === 1.
    const ratingChange = Math.max(1, Math.round(kFactor * (1 - expectedWinner)));

    const winnerNewRating = winnerRating + ratingChange;
    const loserNewRating = Math.max(MIN_RATING, loserRating - ratingChange);

    return {
        winnerNewRating,
        loserNewRating,
        ratingChange,
        expectedWinner,
        expectedLoser,
    };
}

module.exports = {
    calculateEloRatings,
    getExpectedScore,
    getKFactor,
    DEFAULT_K_FACTOR,
    MIN_RATING,
};