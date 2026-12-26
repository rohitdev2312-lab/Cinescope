import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { upcomingApi, type Expectation, type ExpectationSummary } from "../services/upcoming";

type Props = { movieId: string; releaseDate?: string | null };

export default function HypeMeter({ movieId, releaseDate }: Props) {
  const { user } = useAuth();
  const [summary, setSummary] = useState<ExpectationSummary | null>(null);
  const [expectedRating, setExpectedRating] = useState(8);
  const [excitementScore, setExcitementScore] = useState(4);
  const [prediction, setPrediction] = useState<Expectation["prediction"]>("hit");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expectationClosed = Boolean(
    releaseDate && releaseDate.slice(0, 10) < new Date().toISOString().slice(0, 10),
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    upcomingApi.getExpectationSummary(movieId)
      .then((result) => {
        if (!active) return;
        setSummary(result);
        if (result.myExpectation) {
          setExpectedRating(result.myExpectation.expectedRating);
          setExcitementScore(result.myExpectation.excitementScore);
          setPrediction(result.myExpectation.prediction);
        }
        setError(null);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "The Hype Meter could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [movieId]);

  async function submitExpectation() {
    setSaving(true);
    setError(null);
    try {
      setSummary(await upcomingApi.saveExpectation(movieId, {
        expectedRating,
        excitementScore,
        prediction,
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your expectation could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpectation() {
    setSaving(true);
    setError(null);
    try {
      await upcomingApi.deleteExpectation(movieId);
      setSummary(await upcomingApi.getExpectationSummary(movieId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your expectation could not be removed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="hype-meter" aria-labelledby="hype-meter-title">
      <div className="hype-meter-heading">
        <div>
          <span className="eyebrow">COMMUNITY EXPECTATIONS</span>
          <h2 id="hype-meter-title">Hype Meter</h2>
        </div>
        <span className="hype-count">{summary?.count ?? 0} predictions</span>
      </div>

      {loading ? (
        <div className="hype-loading" role="status">Loading community expectations…</div>
      ) : error && !summary ? (
        <div className="hype-error" role="alert">{error}</div>
      ) : (
        <>
          <div className="hype-stats">
            <div>
              <span>Expected rating</span>
              <strong>{summary?.expectedRating?.toFixed(1) ?? "—"}<small> / 10</small></strong>
            </div>
            <div>
              <span>Excitement</span>
              <strong>{summary?.excitementScore?.toFixed(1) ?? "—"}<small> / 5</small></strong>
            </div>
            <div>
              <span>Top prediction</span>
              <strong className="hype-prediction">
                {summary?.count ? dominantPrediction(summary.predictions) : "Awaiting votes"}
              </strong>
            </div>
          </div>
          {summary?.actualRating !== null && summary?.actualRating !== undefined && (
            <p className="hype-comparison">
              Expected <strong>{summary.expectedRating?.toFixed(1) ?? "—"}</strong>
              <span aria-hidden="true"> → </span>
              Community rating <strong>{summary.actualRating.toFixed(1)}</strong>
              <small> · {summary.actualVoteCount} CineScope ratings</small>
            </p>
          )}

          {user && expectationClosed ? (
            <p className="hype-sign-in">Predictions are closed after the catalog release date.</p>
          ) : user ? (
            <div className="hype-form">
              <div className="hype-form-head">
                <h3>Your prediction</h3>
                {summary?.myExpectation && (
                  <button type="button" className="text-button" disabled={saving} onClick={deleteExpectation}>
                    Remove
                  </button>
                )}
              </div>
              <label className="hype-range">
                <span>Expected rating <strong>{expectedRating}/10</strong></span>
                <input
                  type="range"
                  min="1"
                  max="10"
                  step="0.5"
                  value={expectedRating}
                  onChange={(event) => setExpectedRating(Number(event.target.value))}
                />
              </label>
              <div className="hype-control-row">
                <fieldset className="hype-vote-field">
                  <legend>Excitement</legend>
                  <div className="hype-choice-row">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        aria-pressed={excitementScore === score}
                        className={excitementScore === score ? "is-selected" : ""}
                        onClick={() => setExcitementScore(score)}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="hype-select">
                  <span>Box-office prediction</span>
                  <select value={prediction} onChange={(event) => setPrediction(event.target.value as Expectation["prediction"])}>
                    <option value="hit">Hit</option>
                    <option value="average">Average</option>
                    <option value="flop">Flop</option>
                  </select>
                </label>
              </div>
              <div className="hype-submit-row">
                <button className="button button-primary" type="button" onClick={submitExpectation} disabled={saving}>
                  {saving ? "Saving…" : summary?.myExpectation ? "Update prediction" : "Cast prediction"}
                </button>
                {error && <span className="hype-inline-error" role="alert">{error}</span>}
              </div>
            </div>
          ) : (
            <p className="hype-sign-in"><Link to="/login">Sign in</Link> to add your expectation.</p>
          )}
          <p className="hype-disclaimer">Predictions are community opinions, not verified box-office forecasts.</p>
        </>
      )}
    </section>
  );
}

function dominantPrediction(counts: ExpectationSummary["predictions"]): string {
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[1] ? `${sorted[0][0][0].toUpperCase()}${sorted[0][0].slice(1)}` : "Awaiting votes";
}
