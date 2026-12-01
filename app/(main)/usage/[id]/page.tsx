import UsageUserDetail from '@/screens/UsageUserDetail'

export default function Page({ params }: { params: { id: string } }) {
  return <UsageUserDetail id={params.id} />
}
