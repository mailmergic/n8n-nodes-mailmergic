# n8n-nodes-mailmergic

This is an n8n community node. It lets you use [MailMergic](https://mailmergic.com) in your n8n workflows.

MailMergic is a PDF mail merge tool: it fills in your own templates (PDF, Word or Excel) with data and produces one finished document per record, such as certificates, letters, invoices, contracts or filled-in PDF forms. It can email each document to its recipient as an attachment.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation)  
[Operations](#operations)  
[Credentials](#credentials)  
[Compatibility](#compatibility)  
[Usage](#usage)  
[Resources](#resources)  

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

## Operations

**Document**

- **Generate**: fill in a template with one record and get the finished file as binary data, ready for a Gmail, Google Drive or Dropbox node.
- **Generate and Email**: the same, then email the file from one of your verified MailMergic senders.

**Template**

- **Get Many**: list the templates in your account.

## Credentials

You need a MailMergic account on the Pro or Enterprise plan, which include API access.

1. Sign in to [MailMergic](https://my.mailmergic.com).
2. Click the person icon at the top right, then **API**, then **Create API key**.
3. In n8n, create a **MailMergic API** credential and paste the key. Leave **API URL** as it is.

## Compatibility

Built with the `n8n-node` CLI against `n8n-workflow` 2.49.

## Usage

- Templates, their fields and your email senders are set up in the MailMergic web app. The node uses them.
- After you choose a template, **Columns** shows one field for each column the template reads. Map your data into them, or choose **Map Automatically** to fill in every column whose name matches a field of the incoming item (handy after a Google Sheets node).
- If you change the template's fields later, open the node and refresh the columns.
- Each generated document uses one credit of your MailMergic plan.
- **Download File** (on by default) puts the finished file into the item's binary data. Turn it off to get only the file's temporary link.

## Resources

* [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
* [MailMergic API and integrations](https://mailmergic.com/faq/api-and-integrations)
* [MailMergic API documentation](https://www.postman.com/mailmergic-com/mailmergic-api/collection/jbs6pvo/mailmergic-api)
