export default function Brand({ name = 'EVENT GATE' }) {
  const words = name.trim().split(/\s+/)
  return <a className="brand" href="#home" aria-label={`${name} home`}><span>{words.slice(0, -1).join(' ') || words[0]}</span>{words.length > 1 && <b>{words.at(-1)}</b>}</a>
}
