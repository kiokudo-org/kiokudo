from openai import AzureOpenAI
from azure.identity import ChainedTokenCredential, AzureCliCredential, ManagedIdentityCredential, get_bearer_token_provider

scope = "https://cognitiveservices.azure.com/.default"
credential = get_bearer_token_provider(ChainedTokenCredential(
    AzureCliCredential(), # first check local
    ManagedIdentityCredential(), # then check managed identity (for cluster jobs)
), scope)



if __name__ == '__main__':
    client = AzureOpenAI(
        api_version="2025-04-01-preview",
        azure_endpoint="https://dl-openai-3.openai.azure.com/",
        azure_ad_token_provider=credential,
    )

    response = client.responses.create(
        model='gpt-5.3-codex',
        input="2+3=",
    )
    print(response.output_text)
