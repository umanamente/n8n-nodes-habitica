import {
	IDataObject,
	ILoadOptionsFunctions,
	INodeProperties,
	INodePropertyOptions,
	NodeOperationError,
	PreSendAction,
} from 'n8n-workflow';
import { habiticaApiRequest } from '../common/HabiticaApiRequest';
import { guidPattern } from './Common';

export async function getTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const tags: Array<{ id: string; name: string }> = await habiticaApiRequest.call(this, 'GET', 'tags');
	const counts = new Map<string, number>();
	for (const { name } of tags) {
		counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	return tags.map(({ id, name }) => ({
		name: counts.get(name) === 1 ? name : `${name} (${id})`,
		value: id,
	}));
}

const tagId = new RegExp(`^${guidPattern}$`);

const prepareTags: PreSendAction = async function (request) {
	const body = request.body as IDataObject;
	const { tags } = body;
	if (!Array.isArray(tags) || tags.some(id => typeof id !== 'string' || !tagId.test(id))) {
		throw new NodeOperationError(this.getNode(), 'Tags must be an array of Habitica tag UUIDs.', {
			itemIndex: this.getItemIndex(),
		});
	}
	if (tags.length === 0) {
		delete body.tags;
	} else {
		body.tags = [...new Set(tags)];
	}
	return request;
};

export const parameterSelectTags: INodeProperties = {
	displayName: 'Tag Names or IDs',
	name: 'tags',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getTags' },
	default: [],
	description: 'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code-examples/expressions/">expression</a>',
	hint: 'Expressions must return an array of tag IDs, e.g. {{ $json.tags }}',
	routing: {
		send: { type: 'body', property: 'tags', preSend: [prepareTags] },
	},
};
