import { LEAD_ENDPOINT } from './api'

/** The plain HTML a business pastes into its own website. It posts straight to Regulars; no script needed. */
export function leadSnippet(key: string, endpoint = LEAD_ENDPOINT): string {
  return `<form action="${endpoint}" method="POST">
  <input type="hidden" name="key" value="${key}">
  <input name="name" placeholder="Your name" required>
  <input name="email" type="email" placeholder="Email">
  <input name="phone" type="tel" placeholder="Phone">
  <textarea name="message" placeholder="Message"></textarea>
  <!-- Leave this hidden field empty: it catches spam bots. -->
  <input name="website" style="display:none" tabindex="-1" autocomplete="off">
  <!-- Optional: send people to your own thank-you page. -->
  <!-- <input type="hidden" name="redirect" value="https://your-site.com/thanks"> -->
  <button>Send</button>
</form>`
}
