FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ChronoBft.sln ./
COPY src/ChronoBft.Api/ChronoBft.Api.csproj src/ChronoBft.Api/
COPY tests/ChronoBft.Tests/ChronoBft.Tests.csproj tests/ChronoBft.Tests/
RUN dotnet restore ChronoBft.sln

COPY src/ src/
RUN dotnet publish src/ChronoBft.Api/ChronoBft.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:5053
EXPOSE 5053

COPY --from=build /app/publish .
USER app

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://localhost:5053/api/v1/health || exit 1

ENTRYPOINT ["dotnet", "ChronoBft.Api.dll"]
