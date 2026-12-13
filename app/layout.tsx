import "@fontsource-variable/dm-sans";
import "./style.css";
export const metadata = {
  title: "Flowdesk — Team projects",
  description:
    "Manage team projects, documents and release deadlines in a shared workspace.",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
