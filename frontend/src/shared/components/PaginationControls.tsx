import { Button } from 'react-bootstrap'

export function PaginationControls({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1
  const lastItem = Math.min(page * pageSize, total)

  return (
    <div className="pagination-footer">
      <span>
        {firstItem}–{lastItem} sur {total}
      </span>
      <div className="d-flex align-items-center gap-2">
        <Button
          aria-label="Page précédente"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          size="sm"
          variant="outline-secondary"
        >
          <i aria-hidden="true" className="bi bi-chevron-left" />
        </Button>
        <span className="pagination-page">
          {page} / {pageCount}
        </span>
        <Button
          aria-label="Page suivante"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
          size="sm"
          variant="outline-secondary"
        >
          <i aria-hidden="true" className="bi bi-chevron-right" />
        </Button>
      </div>
    </div>
  )
}
