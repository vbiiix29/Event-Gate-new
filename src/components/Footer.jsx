
import Brand from './Brand'

export default function Footer({ brandName }) {
  return (
    <footer className="footer">
      <div>
        <Brand name={brandName} />
        <p>Good events. Great memories. Seamless entry.</p>
      </div>

      <small>
        © {new Date().getFullYear()} {brandName}. All rights reserved.
      </small>
    </footer>
  )
}
