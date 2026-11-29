/** Drawing title block: pairs of label / value cells, two pairs per row. */
export function TitleBlock({ rows }: { rows: [string, string][] }): React.JSX.Element {
  const pairs: [string, string][][] = []
  for (let i = 0; i < rows.length; i += 2) pairs.push(rows.slice(i, i + 2))
  return (
    <table className="titleblock">
      <tbody>
        {pairs.map((pair, r) => (
          <tr key={r}>
            {pair.flatMap(([k, v]) => [<td key={`${k}-k`}>{k}</td>, <td key={`${k}-v`}>{v}</td>])}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
