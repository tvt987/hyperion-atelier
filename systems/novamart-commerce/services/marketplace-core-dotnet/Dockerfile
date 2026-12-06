FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY NovaMart.sln ./
COPY src/NovaMart.Api/NovaMart.Api.csproj src/NovaMart.Api/
COPY tests/NovaMart.Tests/NovaMart.Tests.csproj tests/NovaMart.Tests/
RUN dotnet restore NovaMart.sln
COPY . .
RUN dotnet publish src/NovaMart.Api/NovaMart.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENTRYPOINT ["dotnet", "NovaMart.Api.dll"]
