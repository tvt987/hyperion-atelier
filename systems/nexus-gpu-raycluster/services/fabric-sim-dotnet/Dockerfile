FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY NexusGpuFabric.sln ./
COPY NexusGpuFabric.Api/NexusGpuFabric.Api.csproj NexusGpuFabric.Api/
COPY NexusGpuFabric.Tests/NexusGpuFabric.Tests.csproj NexusGpuFabric.Tests/
RUN dotnet restore NexusGpuFabric.sln

COPY . .
RUN dotnet publish NexusGpuFabric.Api/NexusGpuFabric.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:5080
EXPOSE 5080

COPY --from=build /app/publish ./
ENTRYPOINT ["dotnet", "NexusGpuFabric.Api.dll"]
