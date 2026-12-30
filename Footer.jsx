import Brand from './Brand'
export default function Footer({ brandName }) {
  return <footer className="footer"><div><Brand name={brandName}/><p>Good events. Great memories. Seamless entry.</p></div><small>© {new Date().getFullYear()} {brandName}. Frontend demonstration.</small></footer>
}
