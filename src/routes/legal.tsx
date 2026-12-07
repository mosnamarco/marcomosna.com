import { Link, createFileRoute } from '@tanstack/react-router'
import PolicyPage from '../components/PolicyPage'

export const Route = createFileRoute('/legal')({
  head: () => ({
    meta: [
      { title: 'Legal & Terms of Use | Marco D. Mosna' },
      {
        name: 'description',
        content:
          'Terms for using marcomosna.com, making project inquiries, acceptable use, AI-assisted communications, and intellectual property.',
      },
    ],
  }),
  component: LegalPage,
})

function LegalPage() {
  return (
    <PolicyPage title="Legal & terms of use">
      <p>
        This website is operated by Marco D. Mosna, an independent developer
        based in the Philippines. These terms explain the permitted use of
        marcomosna.com and its contact channels. For questions, email{' '}
        <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>.
      </p>

      <section aria-labelledby="legal-inquiries">
        <h2 id="legal-inquiries">Project inquiries and agreements</h2>
        <p>
          You may use this site to learn about my work and discuss a potential
          project. Sending an inquiry does not create a client relationship,
          reserve availability, or form a service agreement. Scope,
          deliverables, fees, payment terms, ownership, and deadlines must be
          agreed separately in writing.
        </p>
        <p>
          The scope, timeline, and budget sliders are illustrative planning
          tools, not price estimates, promises, or professional advice. Project
          examples describe past work and do not guarantee future results.
        </p>
        <p>
          The online inquiry form sends a confirmation email containing your
          submitted details and notifies Marco with those details. It does not
          create an account or guarantee project acceptance. Security
          verification and rate limits apply. You can also use the email link to
          contact me directly.
        </p>
      </section>

      <section aria-labelledby="legal-use">
        <h2 id="legal-use">Acceptable use and email abuse</h2>
        <p>
          Do not use the site or my email address for spam, repeated unsolicited
          messages, harassment, impersonation, phishing, malware, unlawful
          content, or attempts to disrupt or gain unauthorized access to
          systems. Do not submit information you are not authorized to share.
        </p>
        <p>
          Spammers will be blocked and reported through the relevant email or
          service provider’s abuse channels. Threats, fraud, or other suspected
          unlawful activity may also be reported to the appropriate authorities.
          Reports will be limited to information reasonably necessary to
          document and address the abuse, as explained in the{' '}
          <Link to="/privacy">Privacy Policy</Link>.
        </p>
        <p>
          A good-faith privacy request, complaint, or follow-up is not abuse
          merely because it is inconvenient or critical.
        </p>
      </section>

      <section aria-labelledby="legal-ai">
        <h2 id="legal-ai">AI-assisted communications</h2>
        <p>
          I may introduce external AI services to help filter inquiries and
          prepare or generate responses. External processing means the
          information provided to an AI service is disclosed to that provider.
          The Privacy Policy explains the planned processing and the information
          that must be disclosed before it is enabled.
        </p>
        <p>
          AI can misunderstand your request, incorrectly flag a message, or
          generate inaccurate information. Treat an AI-assisted response as
          preliminary; confirm important scope, pricing, security, and delivery
          details directly with me. You can request human review by email.
        </p>
      </section>

      <section aria-labelledby="legal-ownership">
        <h2 id="legal-ownership">Content and intellectual property</h2>
        <p>
          Unless otherwise stated, original site content belongs to Marco D.
          Mosna. Client work, screenshots, trademarks, logos, and open-source
          materials remain subject to their respective owners’ rights and
          licenses. Displaying them does not imply endorsement or transfer
          ownership.
        </p>
        <p>
          You may view and share links to this site. Do not reproduce protected
          material beyond applicable legal permissions or its stated license
          without permission. You retain ownership of information you submit;
          sending an inquiry does not transfer your intellectual property to me.
        </p>
        <p>
          Do not send passwords, payment details, sensitive personal
          information, or confidential client materials through an initial
          inquiry. Arrange a suitable secure channel and any necessary
          confidentiality agreement first.
        </p>
      </section>

      <section aria-labelledby="legal-limits">
        <h2 id="legal-limits">
          Availability, external links, and responsibility
        </h2>
        <p>
          I aim to keep this site accurate and available, but content may change
          and errors or interruptions may occur. External websites have their
          own terms and privacy practices; I do not control their content or
          availability.
        </p>
        <p>
          To the extent permitted by applicable law, this informational website
          is provided as available without guarantees of uninterrupted or
          error-free use. Nothing here excludes liability, remedies, or consumer
          rights that cannot lawfully be excluded. Any paid services are
          governed by their separate written agreement.
        </p>
      </section>

      <section aria-labelledby="legal-changes">
        <h2 id="legal-changes">Applicable law and updates</h2>
        <p>
          These terms are governed by Philippine law, subject to any mandatory
          protections that apply to you in your jurisdiction. Please contact me
          first to discuss concerns; this does not limit your right to seek
          legal remedies or contact a regulator.
        </p>
        <p>
          Updates will be posted here with a revised date. Material changes
          affecting an existing agreement require the notice or agreement
          required by law and that agreement; a website update does not silently
          rewrite a signed contract.
        </p>
      </section>
    </PolicyPage>
  )
}
