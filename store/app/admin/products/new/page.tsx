import { randomUUID } from 'node:crypto'
import { gate } from '@/lib/server/staff'
import { Editor } from '../Editor'
export default async function Page() { return gate('products', <Editor id={randomUUID()} />) }
