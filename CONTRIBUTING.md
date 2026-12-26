This guide is for developers contributing to the Habitica node for n8n.

# Running tests

Use the Node.js version in [`.node-version`](.node-version) for development and releases.
Install with `npm ci --ignore-scripts` and run `npm test`. The tests build the node
and run n8n's expression evaluator and request routing with a simulated HTTP
response. They require no Habitica account.

[Checks](.github/workflows/checks.yml) runs on pull requests and before releases.
To reproduce its checks locally after installing dependencies, run

```sh
npm audit signatures
npm run prepublishOnly
npm pack --dry-run --ignore-scripts --json | node tests/check-package.cjs
```

# Releases

Use a feature branch for review. Pushing to `master` or `beta` can publish to npm.

- On `master`, semantic-release reads Conventional Commits. Use `feat` for a minor
  release or `fix` for a patch. Keep the prefix in the final squash commit.
  The workflow updates the changelog and both package files, tags the release,
  publishes to npm and creates the GitHub release. It then fast-forwards `beta`
  when possible. The sync uses GitHub's built-in token to avoid a second release.
- A direct push to `beta` publishes a prerelease under the `beta` dist-tag.

Both jobs use [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
from [release.yml](.github/workflows/release.yml). Configure the GitHub Actions
publisher for `umanamente/n8n-nodes-habitica` with the filename `release.yml`,
no environment, and direct `npm publish` enabled. No npm secret is needed.
Only the publishing jobs have permission to request an OIDC token.

If a release fails after creating the Git tag, check the npm version and GitHub
release before retrying. An existing tag can cause semantic-release to skip a retry.

# Terms

* **Resource**: A resource is a type of data in Habitica. For example, `Task`, `User`, `Message`, etc.
* **Operation**: An operation is a function that can be used in a workflow. For example, the "`Get User`" operation is a function that can be used to get a user from Habitica. Operations are grouped by Resource.
* **Trigger**: A trigger is an event that Habitica can send to N8N. For example, a new task is created, a task is updated, etc.

# Adding a Resource

> WARNING: Most likely you don't need to add a new resource. Check if you can add a new [operation](#adding-an-operation-for-a-resource) into an existing resource.

1. Create a new folder in the `operations` folder.  
The name of the folder should be the name of the resource.  
For example, the folder for the `Task` related operations is called `task`.
2. Create a `ResourceName.ts` file in the new folder.  
Actually just copy it from another resource folder and change a couple of strings in the file. 
3. Create a `Header.ts` file in the new folder.  
This file contains the list of operations that are available for the resource.  
Operations related to the resource should be added to the `{RESOURCE}/functions` directory (each operation in its own file). Creating operations is explained in the next section.
4. Add the resource to the `OperationsHeader.ts` file in the `operations` folder.

# Adding an Operation for a Resource

1. Create a new file in the `{RESOURCE}/functions` directory.  
Naming convention is `{Resource}{OperationBriefDescr}.ts`.  
For example, the file for the "Get many tasks" operation is called `TaskGetMany.ts`.
2. This file should export 2 objects:  
   * `{operationBriefDescr}Operation: INodePropertyOptions` - the N8N operation property.  
   Refer to N8N documentation for more information about this property.
   * `{operationBriefDescr}Parameters: INodeProperties[]` - list of parameters for the operation.  
   Users configure the operation through these parameters.
   For example, the "Create Task" operation has the following parameters:
     * `Task Caption` that is used to set the caption of the task that will be created, 
     * `Task Type` that is used to set the type of the task that will be created.
3. Add `operation` and `parameters` to the `Header.ts` file in the resource folder.

# Adding a Trigger

Check the [supported triggers](README.md#supported-triggers) before adding an event.
Please [open an issue](https://github.com/umanamente/n8n-nodes-habitica/issues) first to discuss a new trigger.

Triggers are located in the `triggers` folder (surprise!).

1. Create a new file in the `triggers` directory (or add events to an existing file).
2. Add new events to the `allEventDefinitions` array in the `Common.ts` file in the `triggers` folder.
