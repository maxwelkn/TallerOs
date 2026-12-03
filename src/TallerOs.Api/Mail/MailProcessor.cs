namespace TallerOs.Api.Mail;

internal static class MailProcessor
{
    public static async Task<int> Run(IServiceProvider services)
    {
        using var stopping = new CancellationTokenSource();
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(20));
        Console.CancelKeyPress += Stop;

        try
        {
            do
            {
                await using var scope = services.CreateAsyncScope();
                var sender = scope.ServiceProvider.GetRequiredService<OutboxSender>();
                var sent = await sender.SendPending();
                if (sent > 0)
                    Console.WriteLine($"Correos enviados: {sent}");
            }
            while (await timer.WaitForNextTickAsync(stopping.Token));
            return 0;
        }
        catch (OperationCanceledException) when (stopping.IsCancellationRequested)
        {
            return 0;
        }
        catch (InvalidOperationException error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
        finally
        {
            Console.CancelKeyPress -= Stop;
        }

        void Stop(object? _, ConsoleCancelEventArgs signal)
        {
            signal.Cancel = true;
            stopping.Cancel();
        }
    }
}
