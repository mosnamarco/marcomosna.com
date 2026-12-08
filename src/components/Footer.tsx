import { Link } from '@tanstack/react-router'

export default function Footer() {
  return (
    <footer className="site-footer flex justify-between bg-[#212121] w-full text-center text-xs text-white p-2">
      <span>© 2026 marcomosna.com - All Rights Reserved.</span>
      <div className="grid grid-cols-2 gap-4">
        <Link to="/legal">legal</Link>
        <Link to="/privacy">privacy policy</Link>
      </div>
    </footer>
  )
}
