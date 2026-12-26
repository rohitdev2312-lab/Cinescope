import { useEffect, useState } from "react";
import { communityApi } from "../services/community";

type Report = { id: string; targetType: string; targetId: string; reason: string; details: string; status: string; createdAt: string };

export default function AdminPage() {
  const [summary, setSummary] = useState<{ users: number; posts: number; reviews: number; reports: number; openReports: number } | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([communityApi.adminSummary(), communityApi.adminReports()])
      .then(([metrics, reportPage]) => { setSummary(metrics); setReports(reportPage.results); })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Admin data could not be loaded."));
  }, []);

  async function resolve(report: Report, status: "reviewing" | "resolved" | "dismissed") {
    try {
      await communityApi.resolveReport(report.id, status);
      setReports((current) => current.filter((item) => item.id !== report.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update report.");
    }
  }

  return (
    <div className="page-width admin-page">
      <header className="page-heading"><div><span className="eyebrow">MODERATION CENTER</span><h1>Admin Dashboard</h1></div></header>
      {error && <p className="community-error" role="alert">{error}</p>}
      {summary && <div className="admin-metrics">{[
        ["Users", summary.users], ["Posts", summary.posts], ["Reviews", summary.reviews], ["Reports", summary.reports], ["Open", summary.openReports],
      ].map(([label, value]) => <article key={String(label)}><span>{label}</span><strong>{value}</strong></article>)}</div>}
      <section className="admin-reports">
        <h2>Open reports</h2>
        {reports.map((report) => (
          <article key={report.id}>
            <div><span className="spoiler-label">{report.reason}</span><strong>{report.targetType} · {report.targetId}</strong><p>{report.details || "No details provided."}</p><small>{new Date(report.createdAt).toLocaleString()}</small></div>
            <div className="admin-report-actions">
              <button className="button button-outline" onClick={() => void resolve(report, "dismissed")}>Dismiss</button>
              <button className="button button-primary" onClick={() => void resolve(report, "resolved")}>Resolve</button>
            </div>
          </article>
        ))}
        {!reports.length && !error && <p className="community-muted">No open reports.</p>}
      </section>
    </div>
  );
}
