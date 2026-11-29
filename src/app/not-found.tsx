import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader active="home" />
      <main id="main">
        <div className="frame head">
          <h1>Page not found</h1>
          <p className="role">This address does not exist on the site.</p>
          <p className="contact">
            <Link href="/">Go to the home page</Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
