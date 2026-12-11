import { ArrowUpRight, Compass } from "lucide-react";
import { Link } from "react-router-dom";

export default function AuthLayout({ title, alternateText, alternatePath, alternateLabel, children }) {
  return (
    <section className="auth-layout" aria-labelledby="auth-title">
      <div className="auth-photo">
        <div className="auth-photo-caption">
          <Compass size={30} aria-hidden="true" />
          <p>Campus lost &amp; found</p>
        </div>
      </div>
      <div className="auth-form">
        <h1 id="auth-title">{title}</h1>
        {children}
        <p className="auth-alternate">
          {alternateText} <Link to={alternatePath}>{alternateLabel} <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </p>
      </div>
    </section>
  );
}
