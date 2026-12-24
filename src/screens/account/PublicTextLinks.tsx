import { OpenInNewWindowIcon } from "@radix-ui/react-icons";
import { PRIVACY_POLICY_WEB_URL, TERMS_WEB_URL } from "./accountData";

/** The two public texts, opened outside the app so the choices on this screen stay as they are (board D1-6). */
export function PublicTextLinks() {
  return <div className="mcy-policy-links">{[["Điều khoản sử dụng (web)", TERMS_WEB_URL], ["Chính sách quyền riêng tư (web)", PRIVACY_POLICY_WEB_URL]].map(([label, url]) =>
    <a key={url} href={url} target="_blank" rel="noopener noreferrer"><span>{label}</span><OpenInNewWindowIcon aria-hidden="true" /></a>)}</div>;
}
