import type { Metadata } from "next";
import "./app.css";
import Header from "@/components/Header";
import UserMenu from "@/components/UserMenu";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { getCurrentIdentity } from "@/lib/supabase/auth-server";

export const metadata: Metadata = {
  title: "Canada Online Tutoring",
  description: "Tutoring dashboard for students and professors",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const identity = await getCurrentIdentity();

  return (
    <html lang="en">
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function() {
  var orig = performance.measure.bind(performance);
  performance.measure = function(name, a, b) {
    try {
      return orig(name, a, b);
    } catch (e) {
      if (e instanceof Error && e.message.indexOf('negative time stamp') !== -1) return null;
      throw e;
    }
  };
})();
`,
          }}
        />
        <AuthProvider identity={identity}>
          {identity ? (
            <>
              <Header rightContent={<UserMenu />} />
              <div className="pt-20">{children}</div>
            </>
          ) : (
            children
          )}
        </AuthProvider>
      </body>
    </html>
  );
}
