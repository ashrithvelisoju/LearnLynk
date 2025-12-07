import './globals.css';

export const metadata = {
  title: 'LearnLynk Dashboard',
  description: 'Education Lead Management & Task Automation Platform',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
