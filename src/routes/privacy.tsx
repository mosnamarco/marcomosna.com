import { createFileRoute } from '@tanstack/react-router'
import PolicyPage from '../components/PolicyPage'

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title: 'Privacy Policy | Marco D. Mosna' },
      {
        name: 'description',
        content:
          'How Marco D. Mosna handles project inquiries, email addresses, planned external AI processing, retention, and privacy requests.',
      },
    ],
  }),
  component: PrivacyPage,
})

function PrivacyPage() {
  return (
    <PolicyPage title="Privacy policy">
      <p>
        Marco D. Mosna, based in the Philippines, is responsible for the
        personal information handled through this website and project inquiries.
        Contact <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>{' '}
        with privacy questions or requests.
      </p>
      <p>
        <strong>Current form status:</strong> submitting the inquiry form sends
        your email address, selected project type, and message to this site and
        Resend to deliver a confirmation containing your submitted details and a
        separate notification to Marco containing those same details. Cloudflare
        Turnstile verifies submissions to prevent spam. The form does not create
        an account or send inquiry content to an AI API.
      </p>

      <section aria-labelledby="privacy-collection">
        <h2 id="privacy-collection">Information and purposes</h2>
        <p>
          If you email me, I receive your email address, the name or signature
          you provide, your message, attachments, and ordinary email metadata.
          Online inquiries collect your email address, selected project type,
          and project description when you submit the form.
        </p>
        <p>
          I use inquiry information to understand your request, assess whether I
          can help, respond, discuss a project, maintain relevant
          correspondence, and protect my contact channels from abuse. It is not
          sold or used to train models that I own. An inquiry does not subscribe
          you to a marketing mailing list.
        </p>
        <p>
          Please share only what is needed for the initial discussion. Avoid
          identity documents, passwords, payment information, health
          information, or other sensitive or confidential data, including other
          people’s information that you do not have authority to share.
        </p>
      </section>

      <section aria-labelledby="privacy-ai">
        <h2 id="privacy-ai">External AI processing and its limits</h2>
        <p>
          Planned AI assistance may read inquiry text to identify spam,
          categorize or summarize a request, and draft or generate a response.
          This requires sending the selected text and any personal information
          it contains to an external AI API provider. It would be inaccurate to
          describe that processing as entirely private to my own systems or as
          involving no third parties.
        </p>
        <p>
          I will not use your inquiry to train my own models. Provider-side
          training, logging, storage, and retention depend on the service’s
          contract and configuration. I cannot promise that every external AI
          service has no training or retention by default. My intended setup is
          a business or API service with contractual no-training protections for
          inquiry content.
        </p>
        <p>
          Before enabling this processing for inquiries, I will update this
          notice to identify the provider, the information sent, relevant
          retention and training terms, any overseas processing, and the
          applicable legal basis and choices. The current notice does not
          authorize unspecified AI providers to receive your inquiries.
        </p>
        <p>
          AI may misclassify a legitimate message or produce an inaccurate
          response. You can request human review or ask that your inquiry not be
          processed by AI by emailing me with “Human review” in the subject. AI
          assistance is not a substitute for confirming an agreement directly
          with me.
        </p>
      </section>

      <section aria-labelledby="privacy-recipients">
        <h2 id="privacy-recipients">Service providers and disclosures</h2>
        <p>
          Email, hosting, and security providers may process information needed
          to deliver messages, operate the site, and protect it. If AI
          processing is introduced, the disclosed AI provider will also receive
          the information described above. These providers may operate outside
          the Philippines; relevant processing locations and safeguards must be
          considered before introducing new processing.
        </p>
        <p>
          Resend processes the recipient address and inquiry details for email
          delivery. Cloudflare processes browser and network signals for
          Turnstile verification, including the client IP used in server-side
          verification. The application stores keyed hashes of IP addresses,
          recipient addresses, and verification tokens with rate-limit counters,
          not inquiry text. Expired counters are cleaned up on subsequent
          inquiry attempts after 24 hours; email-provider retention is separate.
        </p>
        <p>
          I do not sell inquiry information or share it for unrelated
          advertising. I may disclose the minimum relevant information when
          legally required, to establish or defend legal claims, or to report
          spam, fraud, threats, or security abuse to a service provider or
          appropriate authority. This can include the abusive message, sender
          details, and relevant headers or logs.
        </p>
      </section>

      <section aria-labelledby="privacy-browser">
        <h2 id="privacy-browser">Browser requests and external resources</h2>
        <p>
          This site loads fonts, technology icons, and a profile image from
          external hosts, including Google Fonts, jsDelivr, Simple Icons,
          TanStack, BullMQ, and LinkedIn’s image service. Your browser contacts
          those hosts directly, which can expose your IP address, browser
          details, and request or referrer information. Their own privacy
          practices apply to those requests. The site does not include inquiry
          text in those asset requests.
        </p>
        <p>
          Hosting and network services may keep technical access and security
          logs. Following a project link takes you to a separate website with
          its own privacy policy. The planning sliders run in your browser and
          do not send their values to an inquiry backend.
        </p>
      </section>

      <section aria-labelledby="privacy-basis">
        <h2 id="privacy-basis">Legal basis, retention, and security</h2>
        <p>
          Depending on the activity and applicable law, handling an inquiry may
          be necessary to take steps at your request before a contract;
          proportionate spam prevention and security may rely on legitimate
          interests; and certain records may be kept to comply with legal
          obligations. Where consent is required, it must be requested
          separately for the relevant purpose. Reading this policy or visiting
          the site is not blanket consent to every kind of processing.
        </p>
        <p>
          Inquiry correspondence is kept only as long as needed to address the
          request, manage an ongoing discussion or project, or meet applicable
          legal and dispute-resolution requirements. Unneeded information should
          be deleted or anonymized; limited abuse-prevention records may be kept
          while needed to prevent recurring abuse. You may ask about retention
          or request deletion, subject to lawful exceptions.
        </p>
        <p>
          Reasonable access controls and security measures should protect
          inquiry data, but no website, email service, or transmission method
          can guarantee absolute security. Contact me promptly if you suspect
          misuse or a disclosure involving your information.
        </p>
      </section>

      <section aria-labelledby="privacy-rights">
        <h2 id="privacy-rights">Your choices and rights</h2>
        <p>
          Subject to applicable law and its exceptions, you may request access
          to or correction of your information, object to processing, request
          erasure or blocking, obtain a portable copy where applicable, and
          withdraw consent for processing that relies on it. Withdrawal does not
          undo processing that was lawful before withdrawal.
        </p>
        <p>
          Email your request to{' '}
          <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>. I may
          need proportionate information to verify your identity before
          releasing or changing records. You can also raise concerns with the{' '}
          <a href="https://privacy.gov.ph/data-subject-rights/">
            Philippine National Privacy Commission
          </a>{' '}
          or another competent privacy authority. Nothing here limits your
          statutory remedies.
        </p>
        <p>
          This site is intended for professional project inquiries and does not
          seek personal information from children. If a child has sent personal
          information, please contact me so I can assess and address it
          appropriately.
        </p>
      </section>

      <section aria-labelledby="privacy-updates">
        <h2 id="privacy-updates">Updates</h2>
        <p>
          I will revise this policy as the site and its data handling change.
          Material new uses, including activation of external AI processing,
          will be explained before they begin, with any additional notice or
          consent required by law. The date at the top identifies the latest
          version.
        </p>
      </section>
    </PolicyPage>
  )
}
