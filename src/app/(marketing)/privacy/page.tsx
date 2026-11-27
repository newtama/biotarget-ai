import Link from "next/link";

export const metadata = {
  title: "Privacy",
  description: "How BioTarget AI handles account, project and research data.",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Privacy</p>
      <h1 className="mt-2 text-[32px] font-semibold tracking-tight">Privacy notice</h1>
      <p className="mt-2 text-[11px] text-muted-foreground">Last updated 27 November 2026</p>

      <div className="prose-research mt-8 text-[14px]">
        <p>
          BioTarget AI is a research prototype. This notice describes what the application stores and
          who it shares it with. It is a plain-language description of the deployed behaviour, not
          legal advice.
        </p>

        <h2>What we store</h2>
        <ul>
          <li><strong>Account:</strong> your name, email address, a password hash, session records and optional profile image.</li>
          <li><strong>Project content:</strong> project names and questions, uploaded gene lists or tables, identifiers, analysis results, structures, compounds, docking parameters and generated reports.</li>
          <li><strong>Operational records:</strong> audit events, job status, provider versions, error messages and access timestamps.</li>
        </ul>

        <h2>What we do not collect</h2>
        <p>
          No analytics or advertising trackers are installed. No uploaded biological content is used
          for product analytics. Do not upload identifiable patient data or protected health
          information: this deployment is for public, de-identified research data only.
        </p>

        <h2>Third parties</h2>
        <p>
          When you run an analysis, identifiers or queries are sent to the relevant public provider:
          MyGene.info, STRING, Reactome, RCSB PDB, PubChem and Europe PMC. These requests are
          necessary to produce the result. The retrieved payload and version are cached with your
          project so the run can be inspected later.
        </p>
        <p>
          If the AI explainer is enabled, the minimum project evidence needed to answer the question
          is sent to the configured model provider. Do not use the explainer for confidential data.
        </p>

        <h2>Storage and access</h2>
        <p>
          Project data is private to the owning account. Research artefacts are stored in private
          storage and served only after an ownership check. Database backups and hosting are provided
          by the operator of this deployment.
        </p>

        <h2>Retention and deletion</h2>
        <p>
          Deleting a project removes its associated assets, mappings, runs, structures, compounds,
          docking records and reports. Account deletion removes the account and its projects. Queue
          and error logs may persist briefly for operational diagnosis.
        </p>

        <h2>Cookies</h2>
        <p>
          The application sets a session cookie to keep you signed in. There are no advertising or
          analytics cookies, so there is no cookie banner.
        </p>

        <h2>Contact</h2>
        <p>
          For access, correction or deletion requests, contact the operator at{" "}
          <a href="mailto:contact@biotarget.ai">contact@biotarget.ai</a>. Replace this address with the
          operator's real contact before a public launch.
        </p>

        <h2>Changes</h2>
        <p>
          If the data handling changes, this notice will be updated and the date above revised.
        </p>
      </div>

      <p className="mt-8 text-[11px] text-muted-foreground">
        See also <Link href="/terms" className="text-primary underline decoration-primary/30 underline-offset-2">Terms of use</Link>.
      </p>
    </div>
  );
}
