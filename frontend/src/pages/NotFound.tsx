import { PageHeader, Button } from '../components/ui'

export default function NotFound() {
  return <PageHeader title="Page not found" description="The page you asked for does not exist." actions={<Button variant="primary" href="/">Go to dashboard</Button>} />
}
