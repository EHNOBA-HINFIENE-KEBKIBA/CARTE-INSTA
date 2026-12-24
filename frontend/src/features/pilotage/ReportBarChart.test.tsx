import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ReportBarChart } from './PilotagePage'

describe('ReportBarChart', () => {
  afterEach(cleanup)

  it('compares the top eight categories and groups the remaining values', () => {
    render(
      <ReportBarChart
        items={Array.from({ length: 10 }, (_, index) => ({
          label: `Catégorie ${index + 1}`,
          value: 10 - index,
        }))}
        title="par structure"
      />,
    )

    expect(screen.getByRole('group', { name: 'Comparaison par structure' })).toBeTruthy()
    expect(screen.getByText('Catégorie 1')).toBeTruthy()
    expect(screen.queryByText('Catégorie 9')).toBeNull()
    expect(screen.getByText('Autres')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Autres : 3' })).toBeTruthy()
  })

  it('shows an empty-state message when there is no report data', () => {
    render(<ReportBarChart items={[]} title="par campagne" />)

    expect(screen.getByText('Aucune donnée.')).toBeTruthy()
  })
})
