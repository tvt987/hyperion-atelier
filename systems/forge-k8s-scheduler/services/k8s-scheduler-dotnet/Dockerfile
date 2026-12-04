FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ForgeK8s.sln ./
COPY ForgeK8s.Api/ForgeK8s.Api.csproj ForgeK8s.Api/
COPY ForgeK8s.Tests/ForgeK8s.Tests.csproj ForgeK8s.Tests/
RUN dotnet restore ForgeK8s.sln

COPY . .
RUN dotnet publish ForgeK8s.Api/ForgeK8s.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:5080
EXPOSE 5080

COPY --from=build /app/publish ./
ENTRYPOINT ["dotnet", "ForgeK8s.Api.dll"]
