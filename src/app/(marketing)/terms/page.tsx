import Link from "next/link";

export const metadata = {
  title: "Terms of use",
  description: "Terms for using the BioTarget AI research prototype.",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Terms</p>
      <h1 className="mt-2 text-[32px] font-semibold tracking-tight">Terms of use</h1>
      <p className="mt-2 text-[11px] text-muted-foreground">Last updated 27 November 2026</p>

      <div className="prose-research mt-8 text-[14px]">
        <h2>Research use only</h2>
        <p>
          BioTarget AI is a research prototype. It is not a medical device, a clinical decision tool,
          or a source of therapeutic advice. Do not use its output to diagnose, treat, or make
          decisions about a patient. Computational predictions are exploratory and require
          independent experimental validation.
        </p>

        <h2>Your responsibilities</h2>
        <ul>
          <li>Upload only public, de-identified research data that you are permitted to use.</li>
          <li>Do not upload patient-identifiable information, protected health information, or data you do not have rights to process.</li>
          <li>Review identifier mappings, organism, structure selection and docking parameters before relying on a result.</li>
          <li>Keep your account credentials secure and use the service lawfully.</li>
        </ul>

        <h2>Third-party resources</h2>
        <p>
          Results depend on public providers and open-source software. Their terms and availability
          are outside our control. You are responsible for complying with the attribution and licence
          requirements of STRING, Reactome, RCSB PDB, PubChem, Europe PMC, AutoDock Vina, Meeko and
          RDKit when you publish or redistribute results.
        </p>

        <h2>No warranty</h2>
        <p>
          The service is provided "as is" without warranties of accuracy, completeness, fitness for a
          particular purpose, or uninterrupted availability. Provider outages, API changes and
          scientific edge cases can produce incomplete or failed runs; the app records those states
          rather than hiding them.
        </p>

        <h2>Limitation of liability</h2>
        <p>
          To the extent permitted by law, the operator is not liable for indirect or consequential
          loss arising from use of the prototype, including decisions made from computational
          predictions. Nothing here excludes liability that cannot legally be excluded.
        </p>

        <h2>Your content</h2>
        <p>
          You retain ownership of the research data you upload. You grant the operator the limited
          permission needed to store, process and display it in order to provide the service. Project
          deletion removes the associated records as described in the privacy notice.
        </p>

        <h2>Changes</h2>
        <p>
          The prototype may change or be withdrawn. Material changes to these terms will be reflected
          in the date above.
        </p>

        <h2>Contact</h2>
        <p>
          Questions about these terms: <a href="mailto:contact@biotarget.ai">contact@biotarget.ai</a>.
          Replace this address with the operator's real contact before a public launch.
        </p>
      </div>

      <p className="mt-8 text-[11px] text-muted-foreground">
        See also <Link href="/privacy" className="text-primary underline decoration-primary/30 underline-offset-2">Privacy notice</Link>.
      </p>
    </div>
  );
}
